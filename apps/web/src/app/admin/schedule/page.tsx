'use client';

import React, { useEffect, useState } from 'react';
import { formatPkr } from '@laboncall/shared';
import { apiFetch } from '@/lib/api';
import { getAdminToken } from '@/lib/admin-auth';

interface AdminArea {
  id: string;
  name: string;
  extraFee?: number | null;
  isActive: boolean;
}

interface SlotOverride {
  id: string;
  dateStr: string;
  isClosed: boolean;
  note?: string | null;
}

export default function AdminSchedulePage() {
  const [areas, setAreas] = useState<AdminArea[]>([]);
  const [overrides, setOverrides] = useState<SlotOverride[]>([]);
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaFee, setNewAreaFee] = useState('0');
  const [closeDate, setCloseDate] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  async function loadAll() {
    const [areasRes, ovRes] = await Promise.all([
      apiFetch<AdminArea[]>('/api/admin/areas', { token: getAdminToken() }),
      apiFetch<SlotOverride[]>('/api/admin/slot-overrides', { token: getAdminToken() }),
    ]);
    if (areasRes.ok && areasRes.data) setAreas(areasRes.data);
    if (ovRes.ok && ovRes.data) setOverrides(ovRes.data);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleAddArea(e: React.FormEvent) {
    e.preventDefault();
    if (!newAreaName.trim()) return;
    const res = await apiFetch('/api/admin/areas', {
      method: 'POST',
      token: getAdminToken(),
      body: JSON.stringify({
        name: newAreaName.trim(),
        extraFee: Number(newAreaFee || 0),
        isActive: true,
      }),
    });
    if (res.ok) {
      setNewAreaName('');
      setNewAreaFee('0');
      await loadAll();
      setToast('Lahore area added.');
    }
  }

  async function toggleArea(area: AdminArea) {
    const res = await apiFetch(`/api/admin/areas/${area.id}`, {
      method: 'PATCH',
      token: getAdminToken(),
      body: JSON.stringify({ isActive: !area.isActive }),
    });
    if (res.ok) await loadAll();
  }

  async function handleCloseDate(e: React.FormEvent) {
    e.preventDefault();
    if (!closeDate) return;
    const res = await apiFetch('/api/admin/slot-overrides', {
      method: 'POST',
      token: getAdminToken(),
      body: JSON.stringify({
        date: closeDate,
        isClosed: true,
        note: closeNote || 'Closed by admin',
      }),
    });
    if (res.ok) {
      setCloseDate('');
      setCloseNote('');
      await loadAll();
      setToast('Date closure saved.');
    }
  }

  return (
    <>
      <header className="bg-background border-b border-border h-[64px] px-lg md:px-xl flex items-center justify-between gap-md">
        <h1 className="font-headline text-title-md text-ink">Schedule &amp; Lahore Areas</h1>
      </header>

      <main className="flex-1 p-lg md:p-xl flex flex-col gap-xl max-w-[1200px]">
        {toast && (
          <div className="rounded-sm bg-primary-tint border border-primary px-lg py-md font-body text-body-sm font-semibold text-primary">
            {toast}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-xl items-start">
          {/* Lahore Areas Served */}
          <section className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-md">
            <h2 className="font-title text-title-md text-ink">Lahore Areas Served</h2>

            <form onSubmit={handleAddArea} className="flex flex-wrap gap-sm">
              <input
                type="text"
                required
                value={newAreaName}
                onChange={(e) => setNewAreaName(e.target.value)}
                placeholder="Area name (e.g. Askari XI)"
                className="h-[40px] flex-1 min-w-[180px] rounded-sm border border-border px-md text-body-sm"
              />
              <input
                type="number"
                min={0}
                value={newAreaFee}
                onChange={(e) => setNewAreaFee(e.target.value)}
                placeholder="Fee"
                className="h-[40px] w-24 rounded-sm border border-border px-md text-body-sm tabular-nums"
              />
              <button
                type="submit"
                className="h-[40px] px-lg rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold"
              >
                + Add area
              </button>
            </form>

            <ul className="divide-y divide-border text-body-sm">
              {areas.map((a) => (
                <li key={a.id} className="py-sm flex items-center justify-between gap-md">
                  <span className="font-medium text-ink">{a.name}</span>
                  <div className="flex items-center gap-md">
                    <span className="font-label text-label-md text-success tabular-nums">
                      {a.isActive ? `Active · ${formatPkr(a.extraFee ?? 0)} fee` : 'Disabled'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleArea(a)}
                      className="text-primary font-semibold hover:underline"
                    >
                      {a.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Date Closures / Overrides */}
          <section className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-md">
            <h2 className="font-title text-title-md text-ink">Holiday &amp; Date Closures</h2>
            <p className="font-body text-body-sm text-muted">
              Closing a date immediately disables it in the public booking date picker and API.
            </p>

            <form onSubmit={handleCloseDate} className="flex flex-col gap-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                <input
                  type="date"
                  required
                  value={closeDate}
                  onChange={(e) => setCloseDate(e.target.value)}
                  className="h-[40px] rounded-sm border border-border px-md text-body-sm"
                />
                <input
                  type="text"
                  value={closeNote}
                  onChange={(e) => setCloseNote(e.target.value)}
                  placeholder="Reason (e.g. Eid holiday)"
                  className="h-[40px] rounded-sm border border-border px-md text-body-sm"
                />
              </div>
              <button
                type="submit"
                className="self-start h-[40px] px-lg rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold"
              >
                Close selected date
              </button>
            </form>

            <ul className="divide-y divide-border text-body-sm pt-sm">
              {overrides.map((ov) => (
                <li key={ov.id} className="py-sm flex items-center justify-between">
                  <span className="font-medium text-ink tabular-nums">{ov.dateStr}</span>
                  <span className="text-danger font-label text-label-md">
                    {ov.isClosed ? `Closed · ${ov.note ?? ''}` : 'Custom capacity'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
