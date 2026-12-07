import { describe, expect, it } from 'vitest';
import {
  normalizePkPhone,
  formatPkPhone,
  formatPkr,
  formatBookingReference,
  canTransitionStatus,
  computeBookingTotals,
  createBookingSchema,
  hasPermission,
} from '../src/index.js';

describe('@laboncall/shared', () => {
  it('normalizes Pakistani phone numbers to +923XXXXXXXXX', () => {
    expect(normalizePkPhone('0300 1234567')).toBe('+923001234567');
    expect(normalizePkPhone('+92 300-1234567')).toBe('+923001234567');
    expect(normalizePkPhone('00923214445566')).toBe('+923214445566');
    expect(normalizePkPhone('042111522662')).toBeNull();
    expect(formatPkPhone('03001234567')).toBe('+92 300 1234567');
  });

  it('formats PKR currency and booking references', () => {
    expect(formatPkr(1450)).toBe('Rs. 1,450');
    expect(formatBookingReference('2026-12-10', 7)).toBe('LOC-261210-0007');
  });

  it('enforces BIZ-010 booking status state machine', () => {
    expect(canTransitionStatus('pending', 'confirmed')).toBe(true);
    expect(canTransitionStatus('pending', 'sample_collected')).toBe(false);
    expect(canTransitionStatus('confirmed', 'confirmed', true)).toBe(true);
    expect(canTransitionStatus('completed', 'cancelled')).toBe(false);
  });

  it('computes server-authoritative booking totals', () => {
    const totals = computeBookingTotals(
      [
        { unitPrice: 1450, compareAtPrice: 1800, patientCount: 2 },
        { unitPrice: 850, compareAtPrice: 1000, patientCount: 1 },
      ],
      null,
      0,
    );
    expect(totals.subtotal).toBe(3750);
    expect(totals.savings).toBe(850);
    expect(totals.collectionFee).toBe(0);
    expect(totals.total).toBe(3750);
  });

  it('validates booking payload and normalizes phone', () => {
    const parsed = createBookingSchema.parse({
      contact: { name: 'Ayesha Khan', phone: '0300 1234567', email: '' },
      address: { areaId: 1, line: 'House 14, Street 6, Block C, DHA Phase 5' },
      schedule: { date: '2026-12-10', slotId: 1 },
      patients: [{ name: 'Ayesha Khan', age: 34, gender: 'female' }],
      items: [{ type: 'service', id: 1, patientIndexes: [0] }],
      consent: true,
    });
    expect(parsed.contact.phone).toBe('+923001234567');
    expect(parsed.contact.email).toBeNull();
  });

  it('enforces RBAC role permissions', () => {
    expect(hasPermission('support_agent', 'bookings:write')).toBe(true);
    expect(hasPermission('support_agent', 'catalog:write')).toBe(false);
    expect(hasPermission('content_manager', 'catalog:write')).toBe(true);
    expect(hasPermission('super_admin', 'users:manage')).toBe(true);
  });
});
