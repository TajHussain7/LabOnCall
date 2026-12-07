'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatDisplayDate, formatPkr } from '@laboncall/shared';
import { apiFetch } from '@/lib/api';
import { getAdminToken } from '@/lib/admin-auth';

interface DashboardSummary {
  today: string;
  targetMinutes: number;
  metrics: {
    pendingCount: number;
    overduePendingCount: number;
    confirmedToday: number;
    collectedToday: number;
    cancelledToday: number;
  };
  unconfirmedQueue: Array<{
    id: string;
    reference: string;
    contactName: string;
    contactPhone: string;
    areaName: string;
    total: number;
    waitMinutes: number;
    isOverdue: boolean;
  }>;
  todaySlots: Array<{
    id: string;
    label: string;
    capacity: number;
    booked: number;
  }>;
}

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [searchQ, setSearchQ] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  async function loadSummary() {
    const res = await apiFetch<DashboardSummary>('/api/admin/dashboard/summary', {
      token: getAdminToken(),
    });
    if (res.ok && res.data) setSummary(res.data);
  }

  useEffect(() => {
    void loadSummary();
  }, []);

  async function handleConfirm(bookingId: string) {
    setConfirmingId(bookingId);
    try {
      const res = await apiFetch(`/api/admin/bookings/${bookingId}/status`, {
        method: 'POST',
        token: getAdminToken(),
        body: JSON.stringify({ status: 'confirmed' }),
      });
      if (res.ok) await loadSummary();
    } finally {
      setConfirmingId(null);
    }
  }

  const m = summary?.metrics;

  return (
    <>
      {/* Top Bar */}
      <header className="bg-background border-b border-border h-[64px] px-lg md:px-xl flex items-center justify-between gap-md">
        <div className="flex items-center gap-md flex-1 max-w-md">
          <label className="relative flex items-center w-full">
            <span className="sr-only">Search bookings or tests</span>
            <span
              className="material-symbols-outlined text-[20px] text-muted absolute left-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search reference, phone, or patient ( / )"
              className="h-[40px] w-full rounded-sm border border-border bg-surface pl-10 pr-md text-body-sm text-ink placeholder:text-muted focus:bg-background focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>
        </div>

        <div className="flex items-center gap-sm shrink-0">
          <span className="hidden sm:inline-flex items-center gap-xs px-md py-xs rounded-pill bg-primary-tint text-primary font-label text-label-md">
            Lahore · {summary ? formatDisplayDate(summary.today) : 'Today'}
          </span>
          <Link
            href="/admin/bookings?new=1"
            className="inline-flex items-center gap-xs min-h-[40px] px-lg rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold hover:bg-primary-dark"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Phone booking</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 p-lg md:p-xl flex flex-col gap-xl max-w-[1200px]">
        <div>
          <h1 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
            Operations Dashboard
          </h1>
          <p className="font-body text-body-sm text-muted">
            Target confirmation time: ≤ {summary?.targetMinutes ?? 15} minutes during working hours.
          </p>
        </div>

        {/* Top 4 Metric Cards (ADM-010) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-lg">
          <div className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
            <p className="font-label text-label-md text-muted">Pending Confirmation</p>
            <p className="font-headline text-headline-lg text-warning tabular-nums mt-xs">
              {m?.pendingCount ?? 0}
            </p>
            <p className="font-body text-body-sm text-warning mt-xs">
              {m?.overduePendingCount ?? 0} waiting &gt; {summary?.targetMinutes ?? 15} mins
            </p>
          </div>
          <div className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
            <p className="font-label text-label-md text-muted">Confirmed Today</p>
            <p className="font-headline text-headline-lg text-primary tabular-nums mt-xs">
              {m?.confirmedToday ?? 0}
            </p>
            <p className="font-body text-body-sm text-muted mt-xs">Across Lahore service areas</p>
          </div>
          <div className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
            <p className="font-label text-label-md text-muted">Collected Today</p>
            <p className="font-headline text-headline-lg text-success tabular-nums mt-xs">
              {m?.collectedToday ?? 0}
            </p>
            <p className="font-body text-body-sm text-muted mt-xs">In lab processing</p>
          </div>
          <div className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
            <p className="font-label text-label-md text-muted">Cancelled Today</p>
            <p className="font-headline text-headline-lg text-danger tabular-nums mt-xs">
              {m?.cancelledToday ?? 0}
            </p>
            <p className="font-body text-body-sm text-muted mt-xs">Slot freed automatically</p>
          </div>
        </div>

        {/* Unconfirmed Queue + Today's Slot Capacity (ADM-011, ADM-012) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
          <section className="lg:col-span-8 bg-background rounded-md border border-border shadow-[0_1px_2px_rgba(15,42,61,0.06)] overflow-hidden">
            <div className="px-lg py-md border-b border-border flex items-center justify-between gap-md">
              <h2 className="font-title text-title-md text-ink">
                Unconfirmed bookings (oldest first)
              </h2>
              <Link
                href="/admin/bookings"
                className="font-body text-body-sm font-semibold text-primary hover:underline"
              >
                View all
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface font-label text-label-md text-muted">
                    <th className="py-md px-lg">Reference</th>
                    <th className="py-md px-md">Patient &amp; Area</th>
                    <th className="py-md px-md">Waiting</th>
                    <th className="py-md px-lg text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-body text-body-sm">
                  {(summary?.unconfirmedQueue ?? [])
                    .filter((row) => {
                      const q = searchQ.trim().toLowerCase();
                      return (
                        !q ||
                        row.reference.toLowerCase().includes(q) ||
                        row.contactName.toLowerCase().includes(q) ||
                        row.contactPhone.includes(q)
                      );
                    })
                    .map((row) => (
                      <tr key={row.id} className="hover:bg-primary-tint/50 h-[52px]">
                        <td className="px-lg font-semibold text-ink tabular-nums">
                          <Link href={`/admin/bookings?ref=${row.reference}`} className="hover:text-primary">
                            {row.reference}
                          </Link>
                        </td>
                        <td className="px-md py-sm">
                          <span className="font-semibold text-ink block">{row.contactName}</span>
                          <span className="text-muted">
                            {row.areaName} · {formatPkr(row.total)}
                          </span>
                        </td>
                        <td className="px-md">
                          {row.isOverdue ? (
                            <span className="inline-flex items-center gap-xs px-sm py-xs rounded-pill bg-accent-tint text-warning font-label text-label-md tabular-nums">
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                schedule
                              </span>
                              <span>{row.waitMinutes}m</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-xs px-sm py-xs rounded-pill bg-surface text-muted font-label text-label-md tabular-nums">
                              {row.waitMinutes}m
                            </span>
                          )}
                        </td>
                        <td className="px-lg text-right">
                          <div className="inline-flex items-center gap-xs">
                            <a
                              href={`tel:${row.contactPhone}`}
                              className="inline-flex items-center justify-center w-9 h-9 rounded-pill border border-border text-primary hover:bg-primary-tint"
                              aria-label={`Call ${row.contactName}`}
                            >
                              <span className="material-symbols-outlined text-[18px]">call</span>
                            </a>
                            <button
                              type="button"
                              disabled={confirmingId === row.id}
                              onClick={() => handleConfirm(row.id)}
                              className="px-md h-9 rounded-pill bg-primary text-on-primary font-label text-label-md hover:bg-primary-dark disabled:opacity-45"
                            >
                              {confirmingId === row.id ? '...' : 'Confirm'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  {summary && summary.unconfirmedQueue.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-lg py-xl text-center text-muted">
                        All bookings confirmed! No pending requests waiting.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Today's Slot Capacity */}
          <section className="lg:col-span-4 bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-md">
            <h2 className="font-title text-title-md text-ink">Today&apos;s slot capacity</h2>
            <ul className="flex flex-col gap-md text-body-sm">
              {(summary?.todaySlots ?? []).map((slot) => {
                const pct = slot.capacity > 0 ? Math.min(100, Math.round((slot.booked / slot.capacity) * 100)) : 0;
                const isFull = slot.booked >= slot.capacity;
                return (
                  <li key={slot.id} className="flex flex-col gap-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-ink tabular-nums">{slot.label}</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {slot.booked} / {slot.capacity}
                        {isFull ? ' (Full)' : ''}
                      </span>
                    </div>
                    <div className="h-2 rounded-pill bg-surface overflow-hidden">
                      <div
                        className={`h-full ${isFull ? 'bg-warning' : 'bg-primary'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
