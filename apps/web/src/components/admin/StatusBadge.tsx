import React from 'react';
import { BookingStatus, STATUS_META } from '@laboncall/shared';

export function StatusBadge({ status }: { status: BookingStatus }) {
  const meta = STATUS_META[status] ?? { label: status, tone: 'primary' };
  const cls =
    meta.tone === 'warning'
      ? 'bg-accent-tint text-warning'
      : meta.tone === 'success'
        ? 'bg-primary-tint text-success'
        : meta.tone === 'danger'
          ? 'bg-accent-tint text-danger'
          : 'bg-primary-tint text-primary';

  return (
    <span className={`inline-flex items-center px-sm py-xs rounded-pill font-label text-label-md ${cls}`}>
      {meta.label}
    </span>
  );
}
