export const BOOKING_STATUSES = [
  'pending',
  'confirmed',
  'collector_assigned',
  'on_the_way',
  'sample_collected',
  'processing',
  'report_ready',
  'completed',
  'cancelled',
  'rejected',
  'no_show',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * Statuses that consume slot capacity (BIZ-012).
 */
export const COUNTING_STATUSES: readonly BookingStatus[] = [
  'pending',
  'confirmed',
  'collector_assigned',
  'on_the_way',
];

/**
 * Allowed status transitions per BIZ-010.
 * Rescheduling transitions a confirmed/collector_assigned booking back to 'confirmed' with a new slot.
 */
export const ALLOWED_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  pending: ['confirmed', 'cancelled', 'rejected'],
  confirmed: ['collector_assigned', 'cancelled', 'confirmed'],
  collector_assigned: ['on_the_way', 'cancelled', 'no_show', 'confirmed'],
  on_the_way: ['sample_collected', 'no_show', 'cancelled'],
  sample_collected: ['processing'],
  processing: ['report_ready'],
  report_ready: ['completed'],
  completed: [],
  cancelled: [],
  rejected: [],
  no_show: [],
};

export function canTransitionStatus(from: BookingStatus, to: BookingStatus, isReschedule = false): boolean {
  if (from === to) {
    return isReschedule && (from === 'confirmed' || from === 'collector_assigned');
  }
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export interface StatusMeta {
  label: string;
  tone: 'warning' | 'primary' | 'success' | 'danger';
  requiresReason?: boolean;
}

export const STATUS_META: Record<BookingStatus, StatusMeta> = {
  pending: { label: 'Pending', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'primary' },
  collector_assigned: { label: 'Collector assigned', tone: 'primary' },
  on_the_way: { label: 'On the way', tone: 'primary' },
  sample_collected: { label: 'Sample collected', tone: 'success' },
  processing: { label: 'Processing', tone: 'primary' },
  report_ready: { label: 'Report ready', tone: 'success' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger', requiresReason: true },
  rejected: { label: 'Rejected', tone: 'danger', requiresReason: true },
  no_show: { label: 'No show', tone: 'danger' },
};
