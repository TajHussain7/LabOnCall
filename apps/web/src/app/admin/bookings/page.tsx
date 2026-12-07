'use client';

import React, { useEffect, useState } from 'react';
import {
  ALLOWED_TRANSITIONS,
  BookingStatus,
  STATUS_META,
  formatDisplayDate,
  formatPkPhone,
  formatPkr,
} from '@laboncall/shared';
import { apiFetch, getApiBaseUrl } from '@/lib/api';
import { getAdminToken } from '@/lib/admin-auth';
import { StatusBadge } from '@/components/admin/StatusBadge';

interface AdminBookingRow {
  id: string;
  reference: string;
  status: BookingStatus;
  contactName: string;
  contactPhone: string;
  addressLine: string;
  scheduledDateStr: string;
  slotLabel: string;
  total: number;
  area: { id: string; name: string };
  collector?: { id: string; fullName: string; phone: string } | null;
  items: Array<{ id: string; nameSnapshot: string; unitPrice: number; quantity: number; lineTotal: number }>;
}

interface BookingDetail extends AdminBookingRow {
  landmark?: string | null;
  customerNotes?: string | null;
  patients: Array<{ id: string; fullName: string; ageYears?: number | null; gender?: string | null }>;
  notes: Array<{ id: string; body: string; createdAt: string; author: { fullName: string } }>;
  files: Array<{ id: string; mimeType: string; signedUrl: string | null }>;
}

interface Collector {
  id: string;
  fullName: string;
  phone: string;
}

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [areas, setAreas] = useState<Array<{ id: string; name: string }>>([]);

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [noteBody, setNoteBody] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);

  async function loadBookings() {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (areaFilter !== 'all') params.set('areaId', areaFilter);
    const res = await apiFetch<{ items: AdminBookingRow[] }>(`/api/admin/bookings?${params.toString()}`, {
      token: getAdminToken(),
    });
    if (res.ok && res.data) {
      setBookings(res.data.items);
      if (!selectedId && res.data.items.length > 0) {
        setSelectedId(res.data.items[0].id);
      }
    }
  }

  async function loadDetail(id: string) {
    const res = await apiFetch<BookingDetail>(`/api/admin/bookings/${id}`, {
      token: getAdminToken(),
    });
    if (res.ok && res.data) setDetail(res.data);
  }

  useEffect(() => {
    void loadBookings();
    apiFetch<Collector[]>('/api/admin/collectors', { token: getAdminToken() }).then((r) => {
      if (r.ok && r.data) setCollectors(r.data);
    });
    apiFetch<Array<{ id: string; name: string }>>('/api/admin/areas', { token: getAdminToken() }).then((r) => {
      if (r.ok && r.data) setAreas(r.data);
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadBookings();
    }, 200);
    return () => clearTimeout(t);
  }, [q, statusFilter, areaFilter]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId]);

  async function handleAssignCollector(collectorId: string) {
    if (!detail || !collectorId) return;
    const res = await apiFetch(`/api/admin/bookings/${detail.id}/assign`, {
      method: 'POST',
      token: getAdminToken(),
      body: JSON.stringify({ collectorId: Number(collectorId) }),
    });
    if (res.ok) {
      await Promise.all([loadBookings(), loadDetail(detail.id)]);
    }
  }

  async function handleTransition(nextStatus: BookingStatus, reason?: string) {
    if (!detail) return;
    const res = await apiFetch(`/api/admin/bookings/${detail.id}/status`, {
      method: 'POST',
      token: getAdminToken(),
      body: JSON.stringify({ status: nextStatus, reason }),
    });
    if (res.ok) {
      setShowCancelModal(false);
      setCancelReason('');
      await Promise.all([loadBookings(), loadDetail(detail.id)]);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !noteBody.trim()) return;
    const res = await apiFetch(`/api/admin/bookings/${detail.id}/notes`, {
      method: 'POST',
      token: getAdminToken(),
      body: JSON.stringify({ body: noteBody.trim() }),
    });
    if (res.ok) {
      setNoteBody('');
      await loadDetail(detail.id);
    }
  }

  const nextStatuses = detail
    ? ALLOWED_TRANSITIONS[detail.status].filter((s) => s !== detail.status && s !== 'cancelled' && s !== 'rejected')
    : [];

  return (
    <>
      <header className="bg-background border-b border-border h-[64px] px-lg md:px-xl flex items-center justify-between gap-md">
        <h1 className="font-headline text-title-md text-ink">Bookings Management</h1>
        <div className="flex items-center gap-sm">
          <a
            href={`${getApiBaseUrl()}/api/admin/bookings/export.csv`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-xs min-h-[40px] px-md rounded-pill border border-border bg-background text-ink font-body text-body-sm font-semibold hover:bg-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>Export CSV</span>
          </a>
        </div>
      </header>

      <main className="flex-1 p-lg md:p-xl grid grid-cols-1 xl:grid-cols-12 gap-xl items-start">
        {/* Left: Filters + Data Table (ADM-020) */}
        <section className="xl:col-span-8 flex flex-col gap-md">
          <div className="bg-background rounded-md border border-border p-md flex flex-wrap items-center gap-sm">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search ref, name, phone..."
              className="h-[40px] flex-1 min-w-[200px] rounded-sm border border-border bg-surface px-md text-body-sm text-ink"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-[40px] rounded-sm border border-border bg-background px-md text-body-sm text-ink"
            >
              <option value="all">All statuses</option>
              {Object.entries(STATUS_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="h-[40px] rounded-sm border border-border bg-background px-md text-body-sm text-ink"
            >
              <option value="all">All Lahore areas</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-background rounded-md border border-border shadow-[0_1px_2px_rgba(15,42,61,0.06)] overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-surface font-label text-label-md text-muted">
                  <th className="py-md px-md">Reference</th>
                  <th className="py-md px-md">Patient</th>
                  <th className="py-md px-md">Area &amp; Slot</th>
                  <th className="py-md px-md">Collector</th>
                  <th className="py-md px-md">Status</th>
                  <th className="py-md px-md text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-body text-body-sm">
                {bookings.map((b) => {
                  const selected = b.id === selectedId;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedId(b.id)}
                      className={`cursor-pointer h-[48px] ${
                        selected ? 'bg-primary-tint/60' : 'hover:bg-primary-tint/35'
                      }`}
                    >
                      <td className="px-md font-semibold text-primary tabular-nums">{b.reference}</td>
                      <td className="px-md font-medium text-ink">{b.contactName}</td>
                      <td className="px-md text-muted">
                        {b.area.name} · {b.slotLabel}
                      </td>
                      <td className="px-md text-ink">{b.collector?.fullName ?? 'Unassigned'}</td>
                      <td className="px-md">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="px-md text-right font-semibold text-ink tabular-nums">
                        {formatPkr(b.total)}
                      </td>
                    </tr>
                  );
                })}
                {bookings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-lg py-xl text-center text-muted">
                      No bookings match these filters yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Selected Booking Detail Panel */}
        <aside className="xl:col-span-4 bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
          {!detail ? (
            <p className="font-body text-body-sm text-muted py-xl text-center">
              Select a booking row to view details and update status.
            </p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-sm pb-md border-b border-border">
                <div>
                  <p className="font-label text-label-md text-primary tabular-nums">{detail.reference}</p>
                  <h2 className="font-headline text-title-md text-ink">{detail.contactName}</h2>
                  <p className="font-body text-body-sm text-muted tabular-nums">
                    {formatPkPhone(detail.contactPhone)}
                  </p>
                </div>
                <div className="flex items-center gap-xs">
                  <a
                    href={`tel:${detail.contactPhone}`}
                    className="w-10 h-10 rounded-pill border border-border flex items-center justify-center text-primary hover:bg-primary-tint"
                    aria-label="Call patient"
                  >
                    <span className="material-symbols-outlined text-[18px]">call</span>
                  </a>
                  <a
                    href={`https://wa.me/${detail.contactPhone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-pill border border-border flex items-center justify-center text-success hover:bg-surface"
                    aria-label="WhatsApp patient"
                  >
                    <span className="material-symbols-outlined text-[18px]">chat</span>
                  </a>
                </div>
              </div>

              <div className="flex flex-col gap-xs text-body-sm">
                <p className="font-label text-label-md text-muted">Address &amp; slot</p>
                <p className="text-ink">
                  {detail.addressLine}, {detail.area.name}, Lahore
                </p>
                <p className="font-semibold text-ink tabular-nums">
                  {formatDisplayDate(detail.scheduledDateStr)} · {detail.slotLabel}
                </p>
                {detail.customerNotes && (
                  <p className="text-muted bg-surface p-sm rounded-sm mt-xs">
                    Note: {detail.customerNotes}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-xs text-body-sm border-t border-border pt-md">
                <p className="font-label text-label-md text-muted">Snapshotted items</p>
                {detail.items.map((item) => (
                  <div key={item.id} className="flex justify-between">
                    <span>
                      {item.nameSnapshot} {item.quantity > 1 ? `×${item.quantity}` : ''}
                    </span>
                    <span className="tabular-nums font-medium">{formatPkr(item.lineTotal)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-semibold text-ink pt-xs border-t border-border">
                  <span>Total (Pay at visit)</span>
                  <span className="tabular-nums">{formatPkr(detail.total)}</span>
                </div>
              </div>

              {detail.files.length > 0 && (
                <div className="flex flex-col gap-xs text-body-sm border-t border-border pt-md">
                  <p className="font-label text-label-md text-muted">Prescription files</p>
                  {detail.files.map((f, idx) => (
                    <a
                      key={f.id}
                      href={f.signedUrl ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-semibold hover:underline"
                    >
                      View Prescription #{idx + 1} ({f.mimeType})
                    </a>
                  ))}
                </div>
              )}

              <label className="flex flex-col gap-xs border-t border-border pt-md">
                <span className="font-label text-label-md text-ink">Assign collector</span>
                <select
                  value={detail.collector?.id ?? ''}
                  onChange={(e) => handleAssignCollector(e.target.value)}
                  className="h-[44px] rounded-sm border border-border bg-background px-md text-body-sm text-ink"
                >
                  <option value="">Select collector...</option>
                  {collectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({formatPkPhone(c.phone)})
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-col gap-sm">
                {nextStatuses.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleTransition(st)}
                    className="w-full min-h-[44px] rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold hover:bg-primary-dark"
                  >
                    Mark as {STATUS_META[st]?.label ?? st}
                  </button>
                ))}

                {ALLOWED_TRANSITIONS[detail.status].includes('cancelled') && (
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(true)}
                    className="w-full min-h-[44px] rounded-pill border border-danger text-danger font-body text-body-sm font-semibold hover:bg-accent-tint"
                  >
                    Cancel with reason
                  </button>
                )}
              </div>

              {showCancelModal && (
                <div className="rounded-sm border border-danger bg-accent-tint p-md flex flex-col gap-sm">
                  <label className="flex flex-col gap-xs">
                    <span className="font-label text-label-md text-danger">Cancellation reason</span>
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="e.g. Patient requested reschedule"
                      className="h-[40px] rounded-sm border border-border bg-background px-md text-body-sm text-ink"
                    />
                  </label>
                  <div className="flex gap-sm">
                    <button
                      type="button"
                      disabled={!cancelReason.trim()}
                      onClick={() => handleTransition('cancelled', cancelReason.trim())}
                      className="px-md h-9 rounded-pill bg-danger text-on-danger font-label text-label-md disabled:opacity-45"
                    >
                      Confirm cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(false)}
                      className="px-md h-9 rounded-pill border border-border bg-background text-ink font-label text-label-md"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}

              {/* Internal Notes */}
              <div className="border-t border-border pt-md flex flex-col gap-sm">
                <p className="font-label text-label-md text-muted">Internal staff notes</p>
                <form onSubmit={handleAddNote} className="flex gap-xs">
                  <input
                    type="text"
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Add internal note..."
                    className="h-[40px] flex-1 rounded-sm border border-border bg-surface px-md text-body-sm text-ink"
                  />
                  <button
                    type="submit"
                    className="px-md h-[40px] rounded-sm bg-primary text-on-primary font-label text-label-md"
                  >
                    Save
                  </button>
                </form>
                <ul className="flex flex-col gap-xs text-body-sm">
                  {detail.notes.map((n) => (
                    <li key={n.id} className="bg-surface p-sm rounded-sm">
                      <span className="font-semibold text-ink">{n.author.fullName}: </span>
                      <span className="text-muted">{n.body}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </aside>
      </main>
    </>
  );
}
