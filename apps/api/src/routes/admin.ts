import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  BookingStatus,
  COUNTING_STATUSES,
  adminStatusTransitionSchema,
  areaUpsertSchema,
  canTransitionStatus,
  createBookingSchema,
  formatSlotRange,
  getKarachiToday,
  packageUpsertSchema,
  pkPhoneSchema,
  serviceUpsertSchema,
  slotOverrideUpsertSchema,
  slotTemplateUpsertSchema,
  staffCreateSchema,
} from '@laboncall/shared';
import { prisma, serializeJson } from '../db/prisma.js';
import { createSessionToken, hashIp, hashPassword, verifyPassword } from '../lib/auth.js';
import { writeAuditLog } from '../lib/audit.js';
import { BookingDomainError, createBookingTransaction } from '../lib/booking-tx.js';
import { createPrivateDownloadUrl } from '../lib/storage.js';
import { processNotificationOutbox } from '../lib/notify.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { env } from '../config/env.js';

export const adminRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many login attempts.' } },
});

function parseId(raw: string | string[]): bigint {
  const val = Array.isArray(raw) ? raw[0] : raw;
  return BigInt(val);
}

// ==================== AUTH ====================
adminRouter.post('/auth/login', loginLimiter, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        email: z.string().trim().email(),
        password: z.string().min(1),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Enter email and password.' } });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
    if (!user || !user.isActive) {
      res.status(401).json({ ok: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } });
      return;
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      res.status(423).json({
        ok: false,
        error: { code: 'ACCOUNT_LOCKED', message: 'Account temporarily locked due to failed logins. Try again later.' },
      });
      return;
    }

    const ok = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!ok) {
      const nextAttempts = user.failedAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedAttempts: nextAttempts,
          lockedUntil: nextAttempts >= 5 ? new Date(Date.now() + 15 * 60_000) : null,
        },
      });
      res.status(401).json({ ok: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } });
      return;
    }

    const { rawId, signedCookie } = createSessionToken();
    const expiresAt = new Date(Date.now() + 12 * 60 * 60_000);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
      }),
      prisma.adminSession.create({
        data: {
          id: rawId,
          userId: user.id,
          expiresAt,
          ipAddress: hashIp(req.ip),
          userAgent: req.get('user-agent') ?? null,
        },
      }),
    ]);

    await writeAuditLog({
      userId: user.id,
      action: 'login',
      entityType: 'user',
      entityId: user.id,
      ipAddress: hashIp(req.ip),
    });

    res.cookie('loc_session', signedCookie, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: env.isProd ? 'none' : 'lax',
      maxAge: 12 * 60 * 60 * 1000,
      path: '/',
    });

    res.json(
      serializeJson({
        ok: true,
        data: {
          token: signedCookie,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
          },
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/auth/logout', requireAdmin, async (req, res, next) => {
  try {
    await prisma.adminSession.delete({ where: { id: req.admin!.sessionId } }).catch(() => {});
    res.clearCookie('loc_session', { path: '/' });
    res.json({ ok: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/auth/logout-all', requireAdmin, async (req, res, next) => {
  try {
    await prisma.adminSession.deleteMany({ where: { userId: req.admin!.id } });
    res.clearCookie('loc_session', { path: '/' });
    res.json({ ok: true, data: { loggedOutAll: true } });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/auth/me', requireAdmin, (req, res) => {
  res.json(
    serializeJson({
      ok: true,
      data: {
        id: req.admin!.id,
        email: req.admin!.email,
        fullName: req.admin!.fullName,
        role: req.admin!.role,
      },
    }),
  );
});

// ==================== DASHBOARD ====================
adminRouter.get('/dashboard/summary', requireAdmin, requirePermission('bookings:read'), async (_req, res, next) => {
  try {
    const todayStr = getKarachiToday();
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const tomorrowDate = new Date(todayDate.getTime() + 86_400_000);
    const dow = todayDate.getUTCDay();

    const [
      pendingCount,
      confirmedToday,
      collectedToday,
      cancelledToday,
      unconfirmedQueue,
      todayTemplates,
      todaySlotCounts,
      targetSetting,
    ] = await Promise.all([
      prisma.booking.count({ where: { status: 'pending' } }),
      prisma.booking.count({ where: { confirmedAt: { gte: todayDate, lt: tomorrowDate } } }),
      prisma.booking.count({ where: { collectedAt: { gte: todayDate, lt: tomorrowDate } } }),
      prisma.booking.count({ where: { cancelledAt: { gte: todayDate, lt: tomorrowDate } } }),
      prisma.booking.findMany({
        where: { status: 'pending' },
        include: { area: true },
        orderBy: { createdAt: 'asc' },
        take: 15,
      }),
      prisma.slotTemplate.findMany({
        where: { dayOfWeek: dow, isActive: true },
        orderBy: { startTime: 'asc' },
      }),
      prisma.booking.groupBy({
        by: ['slotTemplateId'],
        where: {
          scheduledDate: todayDate,
          status: { in: [...COUNTING_STATUSES] },
          slotTemplateId: { not: null },
        },
        _count: { _all: true },
      }),
      prisma.setting.findUnique({ where: { key: 'confirmation_target_minutes' } }),
    ]);

    const targetMinutes = Number(targetSetting?.value ?? 15);
    const bookedMap = new Map<string, number>();
    for (const row of todaySlotCounts) {
      if (row.slotTemplateId !== null) bookedMap.set(row.slotTemplateId.toString(), row._count._all);
    }

    const nowMs = Date.now();
    const queue = unconfirmedQueue.map((b) => {
      const waitMinutes = Math.max(0, Math.floor((nowMs - b.createdAt.getTime()) / 60_000));
      return {
        id: b.id.toString(),
        reference: b.reference,
        contactName: b.contactName,
        contactPhone: b.contactPhone,
        areaName: b.area.name,
        total: b.total,
        waitMinutes,
        isOverdue: waitMinutes > targetMinutes,
        createdAt: b.createdAt,
      };
    });

    const slots = todayTemplates.map((tpl) => {
      const startTime = tpl.startTime.toISOString().slice(11, 16);
      const endTime = tpl.endTime.toISOString().slice(11, 16);
      const booked = bookedMap.get(tpl.id.toString()) ?? 0;
      return {
        id: tpl.id.toString(),
        label: formatSlotRange(startTime, endTime),
        capacity: tpl.capacity,
        booked,
      };
    });

    res.json(
      serializeJson({
        ok: true,
        data: {
          today: todayStr,
          targetMinutes,
          metrics: {
            pendingCount,
            overduePendingCount: queue.filter((q) => q.isOverdue).length,
            confirmedToday,
            collectedToday,
            cancelledToday,
          },
          unconfirmedQueue: queue,
          todaySlots: slots,
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

// ==================== BOOKINGS ====================
adminRouter.get('/bookings', requireAdmin, requirePermission('bookings:read'), async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const areaId = typeof req.query.areaId === 'string' ? req.query.areaId : '';
    const collectorId = typeof req.query.collectorId === 'string' ? req.query.collectorId : '';
    const date = typeof req.query.date === 'string' ? req.query.date : '';
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 25)));

    const where = {
      ...(status && status !== 'all' ? { status: status as BookingStatus } : {}),
      ...(areaId && areaId !== 'all' ? { areaId: BigInt(areaId) } : {}),
      ...(collectorId && collectorId !== 'all' ? { collectorId: BigInt(collectorId) } : {}),
      ...(date ? { scheduledDate: new Date(`${date}T00:00:00.000Z`) } : {}),
      ...(q
        ? {
            OR: [
              { reference: { contains: q, mode: 'insensitive' as const } },
              { contactName: { contains: q, mode: 'insensitive' as const } },
              { contactPhone: { contains: q } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: { area: true, collector: true, items: true, patients: true },
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.booking.count({ where }),
    ]);

    res.json(
      serializeJson({
        ok: true,
        data: {
          items: items.map((b) => ({
            ...b,
            scheduledDateStr: b.scheduledDate.toISOString().slice(0, 10),
            slotLabel: formatSlotRange(b.slotStart.toISOString().slice(11, 16), b.slotEnd.toISOString().slice(11, 16)),
          })),
          total,
          page,
          pageSize,
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/bookings/export.csv', requireAdmin, requirePermission('bookings:export'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const rows = await prisma.booking.findMany({
      where: status && status !== 'all' ? { status: status as BookingStatus } : {},
      include: { area: true, collector: true },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['Reference', 'Status', 'Contact Name', 'Phone', 'Area', 'Address', 'Date', 'Slot', 'Collector', 'Total PKR', 'Created At'].join(',');
    const lines = rows.map((r) =>
      [
        r.reference,
        r.status,
        r.contactName,
        r.contactPhone,
        r.area.name,
        r.addressLine,
        r.scheduledDate.toISOString().slice(0, 10),
        formatSlotRange(r.slotStart.toISOString().slice(11, 16), r.slotEnd.toISOString().slice(11, 16)),
        r.collector?.fullName ?? 'Unassigned',
        r.total,
        r.createdAt.toISOString(),
      ]
        .map(escapeCsv)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="laboncall-bookings.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/bookings/:id', requireAdmin, requirePermission('bookings:read'), async (req, res, next) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: parseId(req.params.id) },
      include: {
        area: true,
        collector: true,
        patients: { orderBy: { position: 'asc' } },
        items: true,
        statusHistory: { include: { user: { select: { fullName: true } } }, orderBy: { createdAt: 'asc' } },
        notes: { include: { author: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' } },
        files: true,
      },
    });
    if (!booking) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found.' } });
      return;
    }

    const signedFiles = await Promise.all(
      booking.files.map(async (f) => ({
        ...f,
        signedUrl: await createPrivateDownloadUrl(f.storageKey, 300),
      })),
    );

    res.json(
      serializeJson({
        ok: true,
        data: {
          ...booking,
          files: signedFiles,
          scheduledDateStr: booking.scheduledDate.toISOString().slice(0, 10),
          slotLabel: formatSlotRange(booking.slotStart.toISOString().slice(11, 16), booking.slotEnd.toISOString().slice(11, 16)),
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/bookings', requireAdmin, requirePermission('bookings:write'), async (req, res, next) => {
  try {
    const parsed = createBookingSchema.safeParse({ ...req.body, consent: true });
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid booking input.' },
      });
      return;
    }

    const created = await createBookingTransaction(parsed.data, {
      source: 'phone',
      createdByUserId: req.admin!.id,
      ipHash: hashIp(req.ip),
      bypassLeadTime: true,
      bypassPhoneLimits: true,
    });

    await writeAuditLog({
      userId: req.admin!.id,
      action: 'create',
      entityType: 'booking',
      entityId: created.id,
      afterData: created,
      ipAddress: hashIp(req.ip),
    });

    res.status(201).json({ ok: true, data: created });
  } catch (err) {
    if (err instanceof BookingDomainError) {
      res.status(err.statusCode).json({ ok: false, error: { code: err.code, message: err.message } });
      return;
    }
    next(err);
  }
});

adminRouter.post('/bookings/:id/status', requireAdmin, requirePermission('bookings:write'), async (req, res, next) => {
  try {
    const parsed = adminStatusTransitionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid status request.' },
      });
      return;
    }

    const bookingId = parseId(req.params.id);
    const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!existing) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found.' } });
      return;
    }

    const nextStatus = parsed.data.status;
    const isReschedule = Boolean(parsed.data.reschedule);
    if (!canTransitionStatus(existing.status as BookingStatus, nextStatus, isReschedule)) {
      res.status(409).json({
        ok: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot move booking from "${existing.status}" to "${nextStatus}".`,
        },
      });
      return;
    }

    if ((nextStatus === 'cancelled' || nextStatus === 'rejected') && !parsed.data.reason?.trim()) {
      res.status(400).json({
        ok: false,
        error: { code: 'REASON_REQUIRED', message: 'A reason is required when cancelling or rejecting a booking.' },
      });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      let schedulePatch: Record<string, unknown> = {};
      if (parsed.data.reschedule) {
        const slot = await tx.slotTemplate.findUnique({ where: { id: BigInt(parsed.data.reschedule.slotId) } });
        if (!slot) throw new BookingDomainError('SLOT_INVALID', 'Selected reschedule slot does not exist.');
        schedulePatch = {
          scheduledDate: new Date(`${parsed.data.reschedule.date}T00:00:00.000Z`),
          slotTemplateId: slot.id,
          slotStart: slot.startTime,
          slotEnd: slot.endTime,
          rescheduleCount: { increment: 1 },
        };
      }

      const now = new Date();
      const row = await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: nextStatus,
          ...(nextStatus === 'confirmed' && !existing.confirmedAt ? { confirmedAt: now } : {}),
          ...(nextStatus === 'sample_collected' ? { collectedAt: now } : {}),
          ...(nextStatus === 'completed' ? { completedAt: now } : {}),
          ...(nextStatus === 'cancelled' || nextStatus === 'rejected'
            ? {
                cancelledAt: now,
                cancelReason: parsed.data.reason ?? null,
                isChargeableCancel: Boolean(parsed.data.isChargeableCancel),
              }
            : {}),
          ...schedulePatch,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          fromStatus: existing.status,
          toStatus: nextStatus,
          changedBy: req.admin!.id,
          note: parsed.data.reason ?? (isReschedule ? 'Rescheduled by staff' : null),
        },
      });

      await writeAuditLog(
        {
          userId: req.admin!.id,
          action: 'status_change',
          entityType: 'booking',
          entityId: bookingId,
          beforeData: { status: existing.status },
          afterData: { status: nextStatus, reason: parsed.data.reason },
          ipAddress: hashIp(req.ip),
        },
        tx,
      );

      // Enqueue status notification if template exists
      const tpl = await tx.notificationTemplate.findFirst({
        where: { triggersOn: nextStatus, isActive: true },
      });
      if (tpl) {
        await tx.notification.create({
          data: {
            bookingId,
            templateId: tpl.id,
            channel: tpl.channel,
            recipient: existing.contactPhone,
            status: 'queued',
            payload: {
              name: existing.contactName,
              reference: existing.reference,
              date: row.scheduledDate.toISOString().slice(0, 10),
              slot: formatSlotRange(row.slotStart.toISOString().slice(11, 16), row.slotEnd.toISOString().slice(11, 16)),
            },
          },
        });
      }

      return row;
    });

    void processNotificationOutbox(5).catch(() => {});

    res.json(serializeJson({ ok: true, data: updated }));
  } catch (err) {
    if (err instanceof BookingDomainError) {
      res.status(err.statusCode).json({ ok: false, error: { code: err.code, message: err.message } });
      return;
    }
    next(err);
  }
});

adminRouter.post('/bookings/:id/assign', requireAdmin, requirePermission('bookings:assign'), async (req, res, next) => {
  try {
    const parsed = z.object({ collectorId: z.coerce.number().int().positive() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Select a valid collector.' } });
      return;
    }
    const bookingId = parseId(req.params.id);
    const collectorId = BigInt(parsed.data.collectorId);

    const [booking, collector] = await Promise.all([
      prisma.booking.findUnique({ where: { id: bookingId } }),
      prisma.collector.findUnique({ where: { id: collectorId } }),
    ]);
    if (!booking || !collector || !collector.isActive) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking or active collector not found.' } });
      return;
    }

    const nextStatus: BookingStatus =
      booking.status === 'pending' || booking.status === 'confirmed' ? 'collector_assigned' : (booking.status as BookingStatus);

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.booking.update({
        where: { id: bookingId },
        data: {
          collectorId,
          status: nextStatus,
          confirmedAt: booking.confirmedAt ?? new Date(),
        },
        include: { collector: true },
      });

      if (nextStatus !== booking.status) {
        await tx.bookingStatusHistory.create({
          data: {
            bookingId,
            fromStatus: booking.status,
            toStatus: nextStatus,
            changedBy: req.admin!.id,
            note: `Assigned to ${collector.fullName}`,
          },
        });
      }

      await writeAuditLog(
        {
          userId: req.admin!.id,
          action: 'assign_collector',
          entityType: 'booking',
          entityId: bookingId,
          beforeData: { collectorId: booking.collectorId?.toString() ?? null },
          afterData: { collectorId: collectorId.toString(), collectorName: collector.fullName },
          ipAddress: hashIp(req.ip),
        },
        tx,
      );

      return row;
    });

    res.json(serializeJson({ ok: true, data: updated }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/bookings/:id/notes', requireAdmin, requirePermission('bookings:write'), async (req, res, next) => {
  try {
    const parsed = z.object({ body: z.string().trim().min(1).max(1000) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Enter a note.' } });
      return;
    }
    const bookingId = parseId(req.params.id);
    const note = await prisma.bookingNote.create({
      data: { bookingId, authorId: req.admin!.id, body: parsed.data.body },
      include: { author: { select: { fullName: true } } },
    });
    res.status(201).json(serializeJson({ ok: true, data: note }));
  } catch (err) {
    next(err);
  }
});

// ==================== CATALOG (CATEGORIES, SERVICES, PACKAGES) ====================
adminRouter.get('/categories', requireAdmin, async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({ orderBy: { sortOrder: 'asc' } });
    res.json(serializeJson({ ok: true, data: categories }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/categories', requireAdmin, requirePermission('catalog:write'), async (req, res, next) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(100),
        slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
        description: z.string().trim().max(400).optional().nullable(),
        icon: z.string().trim().max(60).optional().nullable(),
        sortOrder: z.coerce.number().int().default(0),
        isActive: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid category' } });
      return;
    }
    const created = await prisma.category.create({ data: parsed.data });
    await writeAuditLog({ userId: req.admin!.id, action: 'create', entityType: 'category', entityId: created.id, afterData: created, ipAddress: hashIp(req.ip) });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/services', requireAdmin, async (_req, res, next) => {
  try {
    const services = await prisma.service.findMany({
      where: { deletedAt: null },
      include: { category: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    res.json(serializeJson({ ok: true, data: services }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/services', requireAdmin, requirePermission('catalog:write'), async (req, res, next) => {
  try {
    const parsed = serviceUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid service' } });
      return;
    }
    const created = await prisma.service.create({
      data: {
        ...parsed.data,
        categoryId: BigInt(parsed.data.categoryId),
        createdBy: req.admin!.id,
      },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'create', entityType: 'service', entityId: created.id, afterData: created, ipAddress: hashIp(req.ip) });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/services/:id', requireAdmin, requirePermission('catalog:write'), async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Service not found.' } });
      return;
    }
    const parsed = serviceUpsertSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid service' } });
      return;
    }
    const updated = await prisma.service.update({
      where: { id },
      data: {
        ...parsed.data,
        ...(parsed.data.categoryId ? { categoryId: BigInt(parsed.data.categoryId) } : {}),
      },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'update', entityType: 'service', entityId: id, beforeData: existing, afterData: updated, ipAddress: hashIp(req.ip) });
    res.json(serializeJson({ ok: true, data: updated }));
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/services/:id', requireAdmin, requirePermission('catalog:write'), async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Service not found.' } });
      return;
    }
    // ADM-043: Soft delete / hide if used in historical bookings
    const updated = await prisma.service.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'delete', entityType: 'service', entityId: id, beforeData: existing, afterData: updated, ipAddress: hashIp(req.ip) });
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/services/bulk-price', requireAdmin, requirePermission('catalog:write'), async (req, res, next) => {
  try {
    const parsed = z
      .object({
        categoryId: z.coerce.number().int().positive().optional(),
        percentChange: z.coerce.number().min(-50).max(100),
        previewOnly: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Enter a valid percentage (-50 to +100).' } });
      return;
    }
    const services = await prisma.service.findMany({
      where: {
        deletedAt: null,
        ...(parsed.data.categoryId ? { categoryId: BigInt(parsed.data.categoryId) } : {}),
      },
    });
    const multiplier = 1 + parsed.data.percentChange / 100;
    const changes = services.map((s) => ({
      id: s.id.toString(),
      name: s.name,
      oldPrice: s.price,
      newPrice: Math.max(0, Math.round(s.price * multiplier)),
    }));
    if (!parsed.data.previewOnly) {
      await prisma.$transaction(
        changes.map((c) => prisma.service.update({ where: { id: BigInt(c.id) }, data: { price: c.newPrice } })),
      );
      await writeAuditLog({ userId: req.admin!.id, action: 'bulk_price_update', entityType: 'service', afterData: { percentChange: parsed.data.percentChange, count: changes.length }, ipAddress: hashIp(req.ip) });
    }
    res.json({ ok: true, data: { previewOnly: parsed.data.previewOnly, changes } });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/packages', requireAdmin, async (_req, res, next) => {
  try {
    const packages = await prisma.package.findMany({
      where: { deletedAt: null },
      include: { items: { include: { service: true }, orderBy: { sortOrder: 'asc' } } },
      orderBy: { sortOrder: 'asc' },
    });
    res.json(
      serializeJson({
        ok: true,
        data: packages.map((p) => {
          const sumOfParts = p.items.reduce((acc, i) => acc + i.service.price, 0);
          return { ...p, sumOfParts, savings: sumOfParts - p.price };
        }),
      }),
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/packages', requireAdmin, requirePermission('catalog:write'), async (req, res, next) => {
  try {
    const parsed = packageUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid package' } });
      return;
    }
    const { serviceIds, ...rest } = parsed.data;
    const created = await prisma.package.create({
      data: {
        ...rest,
        items: {
          create: serviceIds.map((sid, idx) => ({ serviceId: BigInt(sid), sortOrder: idx })),
        },
      },
      include: { items: { include: { service: true } } },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'create', entityType: 'package', entityId: created.id, afterData: created, ipAddress: hashIp(req.ip) });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

// ==================== SCHEDULE, AREAS, COLLECTORS ====================
adminRouter.get('/areas', requireAdmin, async (_req, res, next) => {
  try {
    const areas = await prisma.area.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
    res.json(serializeJson({ ok: true, data: areas }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/areas', requireAdmin, requirePermission('schedule:write'), async (req, res, next) => {
  try {
    const parsed = areaUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid area' } });
      return;
    }
    const created = await prisma.area.create({ data: parsed.data });
    await writeAuditLog({ userId: req.admin!.id, action: 'create', entityType: 'area', entityId: created.id, afterData: created, ipAddress: hashIp(req.ip) });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/areas/:id', requireAdmin, requirePermission('schedule:write'), async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const parsed = areaUpsertSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid area update' } });
      return;
    }
    const updated = await prisma.area.update({ where: { id }, data: parsed.data });
    await writeAuditLog({ userId: req.admin!.id, action: 'update', entityType: 'area', entityId: id, afterData: updated, ipAddress: hashIp(req.ip) });
    res.json(serializeJson({ ok: true, data: updated }));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/slot-templates', requireAdmin, async (_req, res, next) => {
  try {
    const templates = await prisma.slotTemplate.findMany({ orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] });
    res.json(
      serializeJson({
        ok: true,
        data: templates.map((t) => ({
          ...t,
          startTimeStr: t.startTime.toISOString().slice(11, 16),
          endTimeStr: t.endTime.toISOString().slice(11, 16),
        })),
      }),
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/slot-templates', requireAdmin, requirePermission('schedule:write'), async (req, res, next) => {
  try {
    const parsed = slotTemplateUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid slot template.' } });
      return;
    }
    const created = await prisma.slotTemplate.create({
      data: {
        dayOfWeek: parsed.data.dayOfWeek,
        startTime: new Date(`1970-01-01T${parsed.data.startTime.slice(0, 5)}:00.000Z`),
        endTime: new Date(`1970-01-01T${parsed.data.endTime.slice(0, 5)}:00.000Z`),
        capacity: parsed.data.capacity,
        isActive: parsed.data.isActive,
      },
    });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/slot-templates/:id', requireAdmin, requirePermission('schedule:write'), async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const parsed = slotTemplateUpsertSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid slot update.' } });
      return;
    }
    const updated = await prisma.slotTemplate.update({
      where: { id },
      data: {
        ...(parsed.data.capacity !== undefined ? { capacity: parsed.data.capacity } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      },
    });
    res.json(serializeJson({ ok: true, data: updated }));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/slot-overrides', requireAdmin, async (_req, res, next) => {
  try {
    const overrides = await prisma.slotOverride.findMany({ orderBy: { date: 'desc' }, take: 50 });
    res.json(serializeJson({ ok: true, data: overrides.map((o) => ({ ...o, dateStr: o.date.toISOString().slice(0, 10) })) }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/slot-overrides', requireAdmin, requirePermission('schedule:write'), async (req, res, next) => {
  try {
    const parsed = slotOverrideUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid date override.' } });
      return;
    }
    const created = await prisma.slotOverride.create({
      data: {
        date: new Date(`${parsed.data.date}T00:00:00.000Z`),
        slotTemplateId: parsed.data.slotTemplateId ? BigInt(parsed.data.slotTemplateId) : null,
        isClosed: parsed.data.isClosed,
        capacity: parsed.data.capacity ?? null,
        note: parsed.data.note ?? null,
        createdBy: req.admin!.id,
      },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'create', entityType: 'slot_override', entityId: created.id, afterData: created, ipAddress: hashIp(req.ip) });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/collectors', requireAdmin, async (_req, res, next) => {
  try {
    const collectors = await prisma.collector.findMany({ orderBy: { fullName: 'asc' } });
    res.json(serializeJson({ ok: true, data: collectors }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/collectors', requireAdmin, requirePermission('schedule:write'), async (req, res, next) => {
  try {
    const parsed = z.object({ fullName: z.string().trim().min(2).max(80), phone: pkPhoneSchema }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid collector' } });
      return;
    }
    const created = await prisma.collector.create({ data: parsed.data });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

// ==================== CONTENT, SETTINGS, USERS, AUDIT ====================
adminRouter.get('/content-bundle', requireAdmin, async (_req, res, next) => {
  try {
    const [settings, banners, faqs, testimonials, pages] = await Promise.all([
      prisma.setting.findMany(),
      prisma.banner.findMany({ orderBy: { sortOrder: 'asc' } }),
      prisma.faq.findMany({ orderBy: { sortOrder: 'asc' } }),
      prisma.testimonial.findMany({ orderBy: { sortOrder: 'asc' } }),
      prisma.page.findMany({ orderBy: { slug: 'asc' } }),
    ]);
    res.json(
      serializeJson({
        ok: true,
        data: {
          settings: Object.fromEntries(settings.map((s) => [s.key, s.value])),
          banners,
          faqs,
          testimonials,
          pages,
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/settings/:key', requireAdmin, requirePermission('content:write'), async (req, res, next) => {
  try {
    const key = String(req.params.key);
    const updated = await prisma.setting.upsert({
      where: { key },
      update: { value: req.body.value, updatedBy: req.admin!.id },
      create: { key, value: req.body.value, updatedBy: req.admin!.id },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'update', entityType: 'setting', entityId: key, afterData: updated, ipAddress: hashIp(req.ip) });
    res.json(serializeJson({ ok: true, data: updated }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/faqs', requireAdmin, requirePermission('content:write'), async (req, res, next) => {
  try {
    const parsed = z
      .object({
        question: z.string().trim().min(4),
        answer: z.string().trim().min(4),
        groupKey: z.string().trim().default('general'),
        sortOrder: z.coerce.number().int().default(0),
        isActive: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid FAQ.' } });
      return;
    }
    const created = await prisma.faq.create({ data: parsed.data });
    res.status(201).json(serializeJson({ ok: true, data: created }));
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/testimonials/:id', requireAdmin, requirePermission('content:write'), async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const updated = await prisma.testimonial.update({
      where: { id },
      data: { isApproved: Boolean(req.body.isApproved) },
    });
    res.json(serializeJson({ ok: true, data: updated }));
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/pages/:slug', requireAdmin, requirePermission('content:write'), async (req, res, next) => {
  try {
    const slug = String(req.params.slug);
    const parsed = z
      .object({
        title: z.string().trim().min(2),
        body: z.string().trim().min(1),
        isPublished: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid page fields.' } });
      return;
    }
    const page = await prisma.page.upsert({
      where: { slug },
      update: parsed.data,
      create: { slug, ...parsed.data },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'update', entityType: 'page', entityId: slug, afterData: page, ipAddress: hashIp(req.ip) });
    res.json(serializeJson({ ok: true, data: page }));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', requireAdmin, requirePermission('users:manage'), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, email: true, fullName: true, phone: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
      orderBy: { id: 'asc' },
    });
    res.json(serializeJson({ ok: true, data: users }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/users', requireAdmin, requirePermission('users:manage'), async (req, res, next) => {
  try {
    const parsed = staffCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid user.' } });
      return;
    }
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        email: parsed.data.email.toLowerCase(),
        fullName: parsed.data.fullName,
        phone: parsed.data.phone ?? null,
        role: parsed.data.role,
        passwordHash,
        isActive: parsed.data.isActive,
      },
      select: { id: true, email: true, fullName: true, role: true, isActive: true },
    });
    await writeAuditLog({ userId: req.admin!.id, action: 'create', entityType: 'user', entityId: user.id, afterData: user, ipAddress: hashIp(req.ip) });
    res.status(201).json(serializeJson({ ok: true, data: user }));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/notifications', requireAdmin, requirePermission('bookings:read'), async (_req, res, next) => {
  try {
    const items = await prisma.notification.findMany({
      include: { booking: { select: { reference: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(serializeJson({ ok: true, data: items }));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/notifications/:id/retry', requireAdmin, requirePermission('bookings:write'), async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    await prisma.notification.update({
      where: { id },
      data: { status: 'queued', nextAttemptAt: new Date() },
    });
    await processNotificationOutbox(5);
    res.json({ ok: true, data: { retried: true } });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', requireAdmin, requirePermission('audit:read'), async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(serializeJson({ ok: true, data: logs }));
  } catch (err) {
    next(err);
  }
});
