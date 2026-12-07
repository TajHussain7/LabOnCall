import { COUNTING_STATUSES, formatSlotRange, getKarachiToday } from '@laboncall/shared';
import { prisma } from '../db/prisma.js';

export interface BookingRules {
  min_lead_hours: number;
  max_days_ahead: number;
  same_day_cutoff: string; // HH:mm in Asia/Karachi
  max_items: number;
  max_patients: number;
}

export const DEFAULT_BOOKING_RULES: BookingRules = {
  min_lead_hours: 3,
  max_days_ahead: 30,
  same_day_cutoff: '17:00',
  max_items: 20,
  max_patients: 8,
};

export async function getBookingRules(): Promise<BookingRules> {
  const row = await prisma.setting.findUnique({ where: { key: 'booking_rules' } });
  if (!row || typeof row.value !== 'object' || row.value === null) {
    return DEFAULT_BOOKING_RULES;
  }
  return { ...DEFAULT_BOOKING_RULES, ...(row.value as Partial<BookingRules>) };
}

function toTimeString(d: Date): string {
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getKarachiNowMinutes(now: Date = new Date()): { dateStr: string; minutesOfDay: number } {
  const dateStr = getKarachiToday(now);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return { dateStr, minutesOfDay: hh * 60 + mm };
}

function parseHhMmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function diffDays(fromYmd: string, toYmd: string): number {
  const a = Date.parse(`${fromYmd}T00:00:00Z`);
  const b = Date.parse(`${toYmd}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export interface AvailableSlot {
  id: string;
  startTime: string;
  endTime: string;
  label: string;
  capacity: number;
  booked: number;
  available: number;
}

export interface DateSlotsResult {
  date: string;
  isClosed: boolean;
  closureReason?: string | null;
  slots: AvailableSlot[];
}

/**
 * Computes available slots for date YYYY-MM-DD per TRD §7.1 and BIZ-004.
 */
export async function getAvailableSlotsForDate(
  dateStr: string,
  options: { now?: Date; bypassLeadTime?: boolean } = {},
): Promise<DateSlotsResult> {
  const now = options.now ?? new Date();
  const rules = await getBookingRules();
  const karachiNow = getKarachiNowMinutes(now);
  const dayOffset = diffDays(karachiNow.dateStr, dateStr);

  if (dayOffset < 0 || dayOffset > rules.max_days_ahead) {
    return { date: dateStr, isClosed: true, closureReason: 'Date is outside the allowed booking window.', slots: [] };
  }

  if (!options.bypassLeadTime && dayOffset === 0) {
    const cutoffMins = parseHhMmToMinutes(rules.same_day_cutoff);
    if (karachiNow.minutesOfDay >= cutoffMins) {
      return { date: dateStr, isClosed: true, closureReason: 'Same-day booking cutoff has passed.', slots: [] };
    }
  }

  const targetDate = new Date(`${dateStr}T00:00:00.000Z`);
  const dow = targetDate.getUTCDay();

  const [templates, overrides, existingBookings] = await Promise.all([
    prisma.slotTemplate.findMany({
      where: { dayOfWeek: dow, isActive: true },
      orderBy: { startTime: 'asc' },
    }),
    prisma.slotOverride.findMany({
      where: { date: targetDate },
    }),
    prisma.booking.groupBy({
      by: ['slotTemplateId'],
      where: {
        scheduledDate: targetDate,
        status: { in: [...COUNTING_STATUSES] },
        slotTemplateId: { not: null },
      },
      _count: { _all: true },
    }),
  ]);

  const dateWideOverride = overrides.find((o) => o.slotTemplateId === null);
  if (dateWideOverride?.isClosed) {
    return {
      date: dateStr,
      isClosed: true,
      closureReason: dateWideOverride.note ?? 'Date is closed.',
      slots: [],
    };
  }

  const bookedMap = new Map<string, number>();
  for (const row of existingBookings) {
    if (row.slotTemplateId !== null) {
      bookedMap.set(row.slotTemplateId.toString(), row._count._all);
    }
  }

  const slotOverrideMap = new Map<string, (typeof overrides)[number]>();
  for (const ov of overrides) {
    if (ov.slotTemplateId !== null) {
      slotOverrideMap.set(ov.slotTemplateId.toString(), ov);
    }
  }

  const slots: AvailableSlot[] = [];
  for (const tpl of templates) {
    const idStr = tpl.id.toString();
    const ov = slotOverrideMap.get(idStr);
    if (ov?.isClosed) continue;

    const startTime = toTimeString(tpl.startTime);
    const endTime = toTimeString(tpl.endTime);

    if (!options.bypassLeadTime && dayOffset === 0) {
      const startMins = parseHhMmToMinutes(startTime);
      if (startMins < karachiNow.minutesOfDay + rules.min_lead_hours * 60) {
        continue;
      }
    }

    const capacity = ov?.capacity ?? tpl.capacity;
    const booked = bookedMap.get(idStr) ?? 0;
    const available = Math.max(0, capacity - booked);
    if (available <= 0) continue;

    slots.push({
      id: idStr,
      startTime,
      endTime,
      label: formatSlotRange(startTime, endTime),
      capacity,
      booked,
      available,
    });
  }

  return { date: dateStr, isClosed: false, slots };
}
