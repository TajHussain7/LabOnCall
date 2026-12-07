import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  createBookingSchema,
  trackBookingSchema,
  formatSlotRange,
  getKarachiToday,
} from '@laboncall/shared';
import { prisma, serializeJson } from '../db/prisma.js';
import { getAvailableSlotsForDate, getBookingRules } from '../lib/slots.js';
import { BookingDomainError, createBookingTransaction } from '../lib/booking-tx.js';
import { createPrivateUploadUrl } from '../lib/storage.js';
import { hashIp } from '../lib/auth.js';
import { processNotificationOutbox } from '../lib/notify.js';
import { env } from '../config/env.js';

export const publicRouter = Router();

const bookingLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: { code: 'RATE_LIMITED', message: 'Too many booking attempts. Please wait a few minutes or call us.' },
  },
});

const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: { code: 'RATE_LIMITED', message: 'Too many lookup attempts. Please wait a minute.' },
  },
});

async function verifyTurnstile(token: string | undefined, remoteIp: string | undefined): Promise<boolean> {
  if (!env.turnstileSecretKey) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({
      secret: env.turnstileSecretKey,
      response: token,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    });
    const json = (await res.json()) as { success?: boolean };
    return Boolean(json.success);
  } catch {
    return false;
  }
}

// GET /api/public/home
publicRouter.get('/home', async (_req, res, next) => {
  try {
    const [
      settingsRows,
      banners,
      homeSections,
      categories,
      featuredServices,
      featuredPackages,
      contentItems,
      testimonials,
      faqs,
      navItems,
    ] = await Promise.all([
      prisma.setting.findMany(),
      prisma.banner.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.homeSection.findMany({ where: { isVisible: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.service.findMany({
        where: { isActive: true, isFeatured: true, deletedAt: null },
        include: { category: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        take: 12,
      }),
      prisma.package.findMany({
        where: { isActive: true, deletedAt: null },
        include: {
          items: {
            include: { service: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        take: 6,
      }),
      prisma.contentItem.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.testimonial.findMany({ where: { isApproved: true }, orderBy: { sortOrder: 'asc' }, take: 9 }),
      prisma.faq.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.navItem.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
    ]);

    const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
    const enrichedPackages = featuredPackages.map((pkg) => {
      const sumOfParts = pkg.items.reduce((acc, item) => acc + item.service.price, 0);
      return {
        ...pkg,
        sumOfParts,
        savings: Math.max(0, sumOfParts - pkg.price),
      };
    });

    res.json(
      serializeJson({
        ok: true,
        data: {
          settings,
          banners,
          homeSections,
          categories,
          featuredServices,
          packages: enrichedPackages,
          howItWorks: contentItems.filter((c) => c.groupKey === 'how_step'),
          trustPoints: contentItems.filter((c) => c.groupKey === 'trust_point'),
          testimonials,
          faqs,
          navItems,
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/public/categories
publicRouter.get('/categories', async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    res.json(serializeJson({ ok: true, data: categories }));
  } catch (err) {
    next(err);
  }
});

// GET /api/public/services
publicRouter.get('/services', async (req, res, next) => {
  try {
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 24)));

    const where = {
      isActive: true,
      deletedAt: null,
      ...(categorySlug && categorySlug !== 'all'
        ? { category: { slug: categorySlug, isActive: true } }
        : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { shortDescription: { contains: q, mode: 'insensitive' as const } },
              { keywords: { has: q.toLowerCase() } },
            ],
          }
        : {}),
    };

    const orderBy =
      sort === 'price-asc'
        ? [{ price: 'asc' as const }]
        : sort === 'price-desc'
          ? [{ price: 'desc' as const }]
          : sort === 'name-asc'
            ? [{ name: 'asc' as const }]
            : [{ isFeatured: 'desc' as const }, { sortOrder: 'asc' as const }, { id: 'asc' as const }];

    const [items, total] = await Promise.all([
      prisma.service.findMany({
        where,
        include: { category: true },
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.service.count({ where }),
    ]);

    res.json(
      serializeJson({
        ok: true,
        data: { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      }),
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/public/services/:slug
publicRouter.get('/services/:slug', async (req, res, next) => {
  try {
    const service = await prisma.service.findFirst({
      where: { slug: req.params.slug, isActive: true, deletedAt: null },
      include: { category: true },
    });
    if (!service) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Test not found.' } });
      return;
    }

    const related = await prisma.service.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        id: { not: service.id },
        categoryId: service.categoryId,
      },
      include: { category: true },
      take: 3,
      orderBy: { sortOrder: 'asc' },
    });

    res.json(serializeJson({ ok: true, data: { service, related } }));
  } catch (err) {
    next(err);
  }
});

// GET /api/public/packages
publicRouter.get('/packages', async (_req, res, next) => {
  try {
    const packages = await prisma.package.findMany({
      where: { isActive: true, deletedAt: null },
      include: {
        items: {
          include: { service: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });

    const enriched = packages.map((pkg) => {
      const sumOfParts = pkg.items.reduce((acc, i) => acc + i.service.price, 0);
      return { ...pkg, sumOfParts, savings: Math.max(0, sumOfParts - pkg.price) };
    });

    res.json(serializeJson({ ok: true, data: enriched }));
  } catch (err) {
    next(err);
  }
});

// GET /api/public/packages/:slug
publicRouter.get('/packages/:slug', async (req, res, next) => {
  try {
    const pkg = await prisma.package.findFirst({
      where: { slug: req.params.slug, isActive: true, deletedAt: null },
      include: {
        items: {
          include: { service: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!pkg) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Package not found.' } });
      return;
    }
    const sumOfParts = pkg.items.reduce((acc, i) => acc + i.service.price, 0);
    res.json(
      serializeJson({
        ok: true,
        data: { ...pkg, sumOfParts, savings: Math.max(0, sumOfParts - pkg.price) },
      }),
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/public/search/suggest?q=
publicRouter.get('/search/suggest', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const [services, packages] = await Promise.all([
      prisma.service.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: 'insensitive' } },
                  { keywords: { has: q.toLowerCase() } },
                ],
              }
            : { isFeatured: true }),
        },
        select: { id: true, name: true, slug: true, price: true },
        orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }],
        take: 6,
      }),
      prisma.package.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          ...(q ? { name: { contains: q, mode: 'insensitive' } } : { isFeatured: true }),
        },
        select: { id: true, name: true, slug: true, price: true },
        take: 2,
      }),
    ]);

    res.json(
      serializeJson({
        ok: true,
        data: [
          ...services.map((s) => ({ type: 'service' as const, ...s })),
          ...packages.map((p) => ({ type: 'package' as const, ...p })),
        ].slice(0, 8),
      }),
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/public/areas
publicRouter.get('/areas', async (_req, res, next) => {
  try {
    const [areas, feeSetting] = await Promise.all([
      prisma.area.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      prisma.setting.findUnique({ where: { key: 'fees' } }),
    ]);
    const defaultFee = Number((feeSetting?.value as { default_collection_fee?: number } | null)?.default_collection_fee ?? 0);
    res.json(
      serializeJson({
        ok: true,
        data: {
          defaultFee,
          areas: areas.map((a) => ({ ...a, effectiveFee: a.extraFee ?? defaultFee })),
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/public/slots?date=YYYY-MM-DD
publicRouter.get('/slots', async (req, res, next) => {
  try {
    const dateParam = typeof req.query.date === 'string' ? req.query.date : getKarachiToday();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      res.status(400).json({ ok: false, error: { code: 'INVALID_DATE', message: 'Use YYYY-MM-DD date format.' } });
      return;
    }
    const result = await getAvailableSlotsForDate(dateParam);
    res.json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/public/slots/calendar
publicRouter.get('/slots/calendar', async (_req, res, next) => {
  try {
    const rules = await getBookingRules();
    const todayStr = getKarachiToday();
    const dates: Array<{ date: string; bookable: boolean; availableSlots: number }> = [];
    const baseMs = Date.parse(`${todayStr}T00:00:00Z`);

    for (let i = 0; i <= Math.min(rules.max_days_ahead, 30); i++) {
      const d = new Date(baseMs + i * 86_400_000).toISOString().slice(0, 10);
      const resSlots = await getAvailableSlotsForDate(d);
      dates.push({
        date: d,
        bookable: !resSlots.isClosed && resSlots.slots.length > 0,
        availableSlots: resSlots.slots.length,
      });
    }

    res.json({
      ok: true,
      data: {
        minDate: todayStr,
        maxDate: new Date(baseMs + rules.max_days_ahead * 86_400_000).toISOString().slice(0, 10),
        dates,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/public/uploads/prescription
publicRouter.post('/uploads/prescription', bookingLimiter, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        mimeType: z.enum(['image/jpeg', 'image/png', 'application/pdf']),
        sizeBytes: z.coerce.number().int().min(1).max(5 * 1024 * 1024),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_FILE',
          message: 'Prescription must be JPG, PNG, or PDF under 5 MB.',
        },
      });
      return;
    }

    const signed = await createPrivateUploadUrl(parsed.data.mimeType);
    res.json({ ok: true, data: signed });
  } catch (err) {
    next(err);
  }
});

// POST /api/public/bookings
publicRouter.post('/bookings', bookingLimiter, async (req, res, next) => {
  try {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        fields[issue.path.join('.')] = issue.message;
      }
      res.status(400).json({
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Please check the highlighted fields.',
          fields,
        },
      });
      return;
    }

    if (parsed.data.website) {
      res.status(400).json({ ok: false, error: { code: 'BOT_DETECTED', message: 'Invalid submission.' } });
      return;
    }

    const captchaOk = await verifyTurnstile(parsed.data.captchaToken, req.ip);
    if (!captchaOk) {
      res.status(400).json({
        ok: false,
        error: { code: 'CAPTCHA_FAILED', message: 'Please complete the verification check and try again.' },
      });
      return;
    }

    const created = await createBookingTransaction(parsed.data, {
      source: 'web',
      ipHash: hashIp(req.ip),
      userAgent: req.get('user-agent') ?? null,
    });

    // Fire-and-forget outbox flush
    void processNotificationOutbox(10).catch(() => {});

    res.status(201).json({ ok: true, data: created });
  } catch (err) {
    if (err instanceof BookingDomainError) {
      res.status(err.statusCode).json({
        ok: false,
        error: { code: err.code, message: err.message, fields: err.fields },
      });
      return;
    }
    next(err);
  }
});

// POST /api/public/bookings/track
publicRouter.post('/bookings/track', trackLimiter, async (req, res, next) => {
  try {
    const parsed = trackBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Enter a valid reference number and mobile number.',
        },
      });
      return;
    }

    const booking = await prisma.booking.findFirst({
      where: {
        reference: parsed.data.reference,
        contactPhone: parsed.data.phone,
      },
      include: {
        area: true,
        items: true,
        patients: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!booking) {
      res.status(404).json({
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: 'No booking found matching that reference and mobile number.',
        },
      });
      return;
    }

    const startTime = booking.slotStart.toISOString().slice(11, 16);
    const endTime = booking.slotEnd.toISOString().slice(11, 16);

    res.json(
      serializeJson({
        ok: true,
        data: {
          reference: booking.reference,
          status: booking.status,
          contactName: booking.contactName,
          areaName: booking.area.name,
          addressLine: booking.addressLine,
          scheduledDate: booking.scheduledDate.toISOString().slice(0, 10),
          slotLabel: formatSlotRange(startTime, endTime),
          subtotal: booking.subtotal,
          collectionFee: booking.collectionFee,
          total: booking.total,
          currency: booking.currency,
          patientCount: booking.patients.length,
          items: booking.items.map((i) => ({
            name: i.nameSnapshot,
            unitPrice: i.unitPrice,
            quantity: i.quantity,
            lineTotal: i.lineTotal,
            preparation: i.preparationSnapshot,
          })),
          history: booking.statusHistory.map((h) => ({
            status: h.toStatus,
            note: h.note,
            at: h.createdAt,
          })),
        },
      }),
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/public/pages/:slug
publicRouter.get('/pages/:slug', async (req, res, next) => {
  try {
    const page = await prisma.page.findFirst({
      where: { slug: req.params.slug, isPublished: true },
    });
    if (!page) {
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Page not found.' } });
      return;
    }
    res.json(serializeJson({ ok: true, data: page }));
  } catch (err) {
    next(err);
  }
});

// POST /api/public/newsletter
publicRouter.post('/newsletter', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        email: z.string().trim().email().optional(),
        phone: z.string().trim().optional(),
      })
      .refine((v) => Boolean(v.email || v.phone), 'Provide email or phone.');
    const result = parsed.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Enter a valid email or phone.' } });
      return;
    }
    if (result.data.email) {
      await prisma.newsletterSubscriber.upsert({
        where: { email: result.data.email },
        update: { unsubscribedAt: null },
        create: { email: result.data.email, phone: result.data.phone ?? null },
      });
    } else {
      await prisma.newsletterSubscriber.create({
        data: { phone: result.data.phone! },
      });
    }
    res.json({ ok: true, data: { subscribed: true } });
  } catch (err) {
    next(err);
  }
});
