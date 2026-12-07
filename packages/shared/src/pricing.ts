export interface PricedLineInput {
  unitPrice: number;
  compareAtPrice?: number | null;
  patientCount: number;
}

export interface BookingTotals {
  subtotal: number;
  savings: number;
  collectionFee: number;
  total: number;
}

/**
 * Server-authoritative booking totals per TRD §7.3 & BIZ-002 / BIZ-003.
 */
export function computeBookingTotals(
  items: readonly PricedLineInput[],
  areaExtraFee: number | null | undefined,
  defaultCollectionFee = 0,
): BookingTotals {
  let subtotal = 0;
  let savings = 0;

  for (const item of items) {
    const qty = Math.max(1, Math.round(item.patientCount));
    const unit = Math.max(0, Math.round(item.unitPrice));
    subtotal += unit * qty;
    if (item.compareAtPrice && item.compareAtPrice > unit) {
      savings += (Math.round(item.compareAtPrice) - unit) * qty;
    }
  }

  const collectionFee = Math.max(0, Math.round(areaExtraFee ?? defaultCollectionFee));
  return {
    subtotal,
    savings,
    collectionFee,
    total: subtotal + collectionFee,
  };
}
