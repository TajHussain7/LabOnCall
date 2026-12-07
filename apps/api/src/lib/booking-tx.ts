import {
  BookingSource,
  Prisma,
} from '@prisma/client';
import {
  COUNTING_STATUSES,
  CreateBookingInput,
  computeBookingTotals,
  formatBookingReference,
  formatDisplayDate,
  formatPkr,
  formatSlotRange,
} from '@laboncall/shared';
import { prisma } from '../db/prisma.js';
import { getBookingRules } from './slots.js';

export class BookingDomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

function toTimeString(d: Date): string {
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface CreateBookingOptions {
  source?: BookingSource;
  createdByUserId?: bigint | null;
  ipHash?: string | null;
  userAgent?: string | null;
  bypassLeadTime?: boolean;
  bypassPhoneLimits?: boolean;
}

/**
 * Creates a booking inside a single SERIALIZABLE-like advisory-locked transaction (TRD §7.2).
 */
export async function createBookingTransaction(
  input: CreateBookingInput,
  options: CreateBookingOptions = {},
) {
  const source = options.source ?? 'web';
  const rules = await getBookingRules();

  if (input.patients.length > rules.max_patients) {
    throw new BookingDomainError('TOO_MANY_PATIENTS', `Maximum ${rules.max_patients} patients per booking.`);
  }
  if (input.items.length > rules.max_items) {
    throw new BookingDomainError('TOO_MANY_ITEMS', `Maximum ${rules.max_items} items per booking.`);
  }

  // Check phone blocklist & abuse limits (BIZ-008)
  const blocked = await prisma.blockedPhone.findUnique({
    where: { phone: input.contact.phone },
  });
  if (blocked) {
    throw new BookingDomainError('PHONE_BLOCKED', 'Unable to accept booking for this phone number. Please call support.', 403);
  }

  if (!options.bypassPhoneLimits) {
    const [pendingCount, last24hCount] = await Promise.all([
      prisma.booking.count({
        where: { contactPhone: input.contact.phone, status: 'pending' },
      }),
      prisma.booking.count({
        where: {
          contactPhone: input.contact.phone,
          createdAt: { gte: new Date(Date.now() - 86_400_000) },
        },
      }),
    ]);

    if (pendingCount >= 3) {
      throw new BookingDomainError(
        'PENDING_LIMIT_REACHED',
        'You already have 3 pending bookings awaiting confirmation. Please call us to add another.',
        429,
      );
    }
    if (last24hCount >= 5) {
      throw new BookingDomainError(
        'DAILY_PHONE_LIMIT',
        'Too many bookings from this mobile number in the last 24 hours. Please call support.',
        429,
      );
    }
  }

  const targetDate = new Date(`${input.schedule.date}T00:00:00.000Z`);
  const slotIdBigInt = BigInt(input.schedule.slotId);
  const areaIdBigInt = BigInt(input.address.areaId);

  return prisma.$transaction(async (tx) => {
    // 1. Advisory lock on date + slot to prevent overbooking under concurrency
    const lockKey = `${input.schedule.date}:${input.schedule.slotId}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;

    // 2. Verify Lahore area is active (BIZ-001)
    const area = await tx.area.findUnique({ where: { id: areaIdBigInt } });
    if (!area || !area.isActive) {
      throw new BookingDomainError('AREA_INACTIVE', 'Selected Lahore area is currently unavailable.', 400, {
        'address.areaId': 'Please select an active Lahore area.',
      });
    }

    // 3. Re-check slot template, overrides, and live capacity
    const slotTemplate = await tx.slotTemplate.findUnique({ where: { id: slotIdBigInt } });
    if (!slotTemplate || !slotTemplate.isActive || slotTemplate.dayOfWeek !== targetDate.getUTCDay()) {
      throw new BookingDomainError('SLOT_INVALID', 'Selected time slot is not available for that date.');
    }

    const overrides = await tx.slotOverride.findMany({
      where: { date: targetDate },
    });
    const dateClosed = overrides.find((o) => o.slotTemplateId === null && o.isClosed);
    if (dateClosed) {
      throw new BookingDomainError('DATE_CLOSED', dateClosed.note ?? 'Selected date is closed for home collection.');
    }
    const slotOverride = overrides.find((o) => o.slotTemplateId === slotIdBigInt);
    if (slotOverride?.isClosed) {
      throw new BookingDomainError('SLOT_CLOSED', 'That time slot is closed. Please choose another slot.');
    }

    const effectiveCapacity = slotOverride?.capacity ?? slotTemplate.capacity;
    const bookedCount = await tx.booking.count({
      where: {
        scheduledDate: targetDate,
        slotTemplateId: slotIdBigInt,
        status: { in: [...COUNTING_STATUSES] },
      },
    });

    if (bookedCount >= effectiveCapacity) {
      throw new BookingDomainError(
        'SLOT_FULL',
        'That time slot just filled up. Please pick another available slot.',
        409,
      );
    }

    // 4. Load live services & packages (never trust client prices)
    const serviceIds = input.items.filter((i) => i.type === 'service').map((i) => BigInt(i.id));
    const packageIds = input.items.filter((i) => i.type === 'package').map((i) => BigInt(i.id));

    const [services, packages, defaultFeeSetting] = await Promise.all([
      serviceIds.length > 0
        ? tx.service.findMany({ where: { id: { in: serviceIds }, isActive: true, deletedAt: null } })
        : Promise.resolve([]),
      packageIds.length > 0
        ? tx.package.findMany({
            where: { id: { in: packageIds }, isActive: true, deletedAt: null },
            include: { items: { include: { service: true } } },
          })
        : Promise.resolve([]),
      tx.setting.findUnique({ where: { key: 'fees' } }),
    ]);

    const serviceMap = new Map(services.map((s) => [s.id.toString(), s]));
    const packageMap = new Map(packages.map((p) => [p.id.toString(), p]));
    const defaultFee = Number(
      (defaultFeeSetting?.value as { default_collection_fee?: number } | null)?.default_collection_fee ?? 0,
    );

    const resolvedItems: Array<{
      itemType: 'service' | 'package';
      serviceId: bigint | null;
      packageId: bigint | null;
      nameSnapshot: string;
      unitPrice: number;
      compareAtSnapshot: number | null;
      preparationSnapshot: string | null;
      patientIndexes: number[];
      lineTotal: number;
    }> = [];

    for (const item of input.items) {
      const patientIndexes = Array.from(
        new Set(
          (item.patientIndexes && item.patientIndexes.length > 0 ? item.patientIndexes : [0]).filter(
            (idx) => idx >= 0 && idx < input.patients.length,
          ),
        ),
      );
      const effectiveIndexes = patientIndexes.length > 0 ? patientIndexes : [0];

      if (item.type === 'service') {
        const svc = serviceMap.get(String(item.id));
        if (!svc) {
          throw new BookingDomainError('ITEM_UNAVAILABLE', `Service #${item.id} is no longer available.`);
        }
        resolvedItems.push({
          itemType: 'service',
          serviceId: svc.id,
          packageId: null,
          nameSnapshot: svc.name,
          unitPrice: svc.price,
          compareAtSnapshot: svc.compareAtPrice,
          preparationSnapshot: svc.preparation,
          patientIndexes: effectiveIndexes,
          lineTotal: svc.price * effectiveIndexes.length,
        });
      } else {
        const pkg = packageMap.get(String(item.id));
        if (!pkg) {
          throw new BookingDomainError('ITEM_UNAVAILABLE', `Package #${item.id} is no longer available.`);
        }
        const sumOfParts = pkg.items.reduce((acc, pi) => acc + pi.service.price, 0);
        const prepParts = pkg.items
          .map((pi) => pi.service.preparation)
          .filter((p): p is string => Boolean(p));
        resolvedItems.push({
          itemType: 'package',
          serviceId: null,
          packageId: pkg.id,
          nameSnapshot: pkg.name,
          unitPrice: pkg.price,
          compareAtSnapshot: sumOfParts > pkg.price ? sumOfParts : null,
          preparationSnapshot: prepParts.length > 0 ? Array.from(new Set(prepParts)).join(' ') : null,
          patientIndexes: effectiveIndexes,
          lineTotal: pkg.price * effectiveIndexes.length,
        });
      }
    }

    const totals = computeBookingTotals(
      resolvedItems.map((i) => ({
        unitPrice: i.unitPrice,
        compareAtPrice: i.compareAtSnapshot,
        patientCount: i.patientIndexes.length,
      })),
      area.extraFee,
      defaultFee,
    );

    // 5. Atomic daily sequence in booking_counters
    const counterRows = await tx.$queryRaw<Array<{ last_seq: number }>>`
      INSERT INTO booking_counters (day, last_seq)
      VALUES (${targetDate}::date, 1)
      ON CONFLICT (day) DO UPDATE SET last_seq = booking_counters.last_seq + 1
      RETURNING last_seq
    `;
    const seq = counterRows[0]?.last_seq ?? 1;
    const reference = formatBookingReference(input.schedule.date, seq);

    // 6. Insert booking + patients + items + status history + notifications outbox
    const booking = await tx.booking.create({
      data: {
        reference,
        status: 'pending',
        source,
        contactName: input.contact.name,
        contactPhone: input.contact.phone,
        contactEmail: input.contact.email ?? null,
        areaId: area.id,
        addressLine: input.address.line,
        landmark: input.address.landmark ?? null,
        scheduledDate: targetDate,
        slotTemplateId: slotTemplate.id,
        slotStart: slotTemplate.startTime,
        slotEnd: slotTemplate.endTime,
        subtotal: totals.subtotal,
        collectionFee: totals.collectionFee,
        total: totals.total,
        customerNotes: input.notes ?? null,
        consentAt: new Date(),
        ipHash: options.ipHash ?? null,
        userAgent: options.userAgent ?? null,
        createdBy: options.createdByUserId ?? null,
      },
    });

    const createdPatients = [];
    for (let idx = 0; idx < input.patients.length; idx++) {
      const p = input.patients[idx];
      const row = await tx.bookingPatient.create({
        data: {
          bookingId: booking.id,
          position: idx,
          fullName: p.name,
          ageYears: p.age ?? null,
          gender: p.gender ?? null,
        },
      });
      createdPatients.push(row);
    }

    for (const item of resolvedItems) {
      const createdItem = await tx.bookingItem.create({
        data: {
          bookingId: booking.id,
          itemType: item.itemType,
          serviceId: item.serviceId,
          packageId: item.packageId,
          nameSnapshot: item.nameSnapshot,
          unitPrice: item.unitPrice,
          compareAtSnapshot: item.compareAtSnapshot,
          preparationSnapshot: item.preparationSnapshot,
          quantity: item.patientIndexes.length,
          lineTotal: item.lineTotal,
        },
      });

      for (const pIdx of item.patientIndexes) {
        const patientRow = createdPatients[pIdx];
        if (patientRow) {
          await tx.bookingItemPatient.create({
            data: {
              bookingItemId: createdItem.id,
              bookingPatientId: patientRow.id,
            },
          });
        }
      }
    }

    if (input.prescriptionFiles && input.prescriptionFiles.length > 0) {
      await tx.bookingFile.createMany({
        data: input.prescriptionFiles.map((f) => ({
          bookingId: booking.id,
          kind: 'prescription',
          storageKey: f.storageKey,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
        })),
      });
    }

    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        fromStatus: null,
        toStatus: 'pending',
        changedBy: options.createdByUserId ?? null,
        note: source === 'web' ? 'Submitted via public website' : `Created via ${source}`,
      },
    });

    // BIZ-014: Include preparation notes in confirmation payload
    const preparationNotes = Array.from(
      new Set(resolvedItems.map((i) => i.preparationSnapshot).filter((p): p is string => Boolean(p))),
    ).join(' | ');

    const slotLabel = formatSlotRange(toTimeString(slotTemplate.startTime), toTimeString(slotTemplate.endTime));
    const dateLabel = formatDisplayDate(input.schedule.date);

    // Outbox notification for patient + support alert
    const template = await tx.notificationTemplate.findFirst({
      where: { key: 'booking_received', channel: 'whatsapp', isActive: true },
    });

    await tx.notification.create({
      data: {
        bookingId: booking.id,
        templateId: template?.id ?? null,
        channel: 'whatsapp',
        recipient: booking.contactPhone,
        status: 'queued',
        payload: {
          name: booking.contactName,
          reference: booking.reference,
          date: dateLabel,
          slot: slotLabel,
          total: formatPkr(booking.total),
          preparation: preparationNotes || 'No special fasting required.',
        } as Prisma.InputJsonValue,
      },
    });

    return {
      id: booking.id.toString(),
      reference: booking.reference,
      status: booking.status,
      scheduledDate: input.schedule.date,
      slotLabel,
      areaName: area.name,
      addressLine: booking.addressLine,
      subtotal: booking.subtotal,
      collectionFee: booking.collectionFee,
      total: booking.total,
      currency: booking.currency,
      items: resolvedItems.map((i) => ({
        name: i.nameSnapshot,
        unitPrice: i.unitPrice,
        quantity: i.patientIndexes.length,
        lineTotal: i.lineTotal,
        preparation: i.preparationSnapshot,
      })),
    };
  });
}
