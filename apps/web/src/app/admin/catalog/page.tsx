'use client';

import React, { useEffect, useState } from 'react';
import { formatPkr } from '@laboncall/shared';
import { apiFetch } from '@/lib/api';
import { getAdminToken } from '@/lib/admin-auth';

interface AdminService {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number | null;
  sampleType?: string | null;
  preparation?: string | null;
  turnaroundText?: string | null;
  isActive: boolean;
  isFeatured: boolean;
  category: { id: string; name: string };
}

interface AdminCategory {
  id: string;
  name: string;
  slug: string;
}

export default function AdminCatalogPage() {
  const [services, setServices] = useState<AdminService[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [editing, setEditing] = useState<Partial<AdminService> | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPct, setBulkPct] = useState('5');
  const [bulkPreview, setBulkPreview] = useState<Array<{ id: string; name: string; oldPrice: number; newPrice: number }>>([]);
  const [toast, setToast] = useState<string | null>(null);

  async function loadAll() {
    const [svcRes, catRes] = await Promise.all([
      apiFetch<AdminService[]>('/api/admin/services', { token: getAdminToken() }),
      apiFetch<AdminCategory[]>('/api/admin/categories', { token: getAdminToken() }),
    ]);
    if (svcRes.ok && svcRes.data) setServices(svcRes.data);
    if (catRes.ok && catRes.data) setCategories(catRes.data);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const isNew = !editing.id;
    const payload = {
      categoryId: Number(editing.categoryId ?? categories[0]?.id ?? 1),
      name: editing.name ?? '',
      slug:
        editing.slug ??
        (editing.name ?? '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      price: Number(editing.price ?? 0),
      compareAtPrice: editing.compareAtPrice ? Number(editing.compareAtPrice) : null,
      sampleType: editing.sampleType ?? 'Blood',
      preparation: editing.preparation ?? '',
      turnaroundText: editing.turnaroundText ?? 'Same day',
      isActive: editing.isActive ?? true,
      isFeatured: editing.isFeatured ?? false,
    };

    const res = await apiFetch(isNew ? '/api/admin/services' : `/api/admin/services/${editing.id}`, {
      method: isNew ? 'POST' : 'PATCH',
      token: getAdminToken(),
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      setEditing(null);
      await loadAll();
      showToast(isNew ? 'Service created and published.' : 'Service updated and logged to audit trail.');
    }
  }

  async function runBulkPrice(previewOnly: boolean) {
    const res = await apiFetch<{ changes: typeof bulkPreview }>('/api/admin/services/bulk-price', {
      method: 'POST',
      token: getAdminToken(),
      body: JSON.stringify({ percentChange: Number(bulkPct), previewOnly }),
    });
    if (res.ok && res.data) {
      if (previewOnly) {
        setBulkPreview(res.data.changes);
      } else {
        setBulkOpen(false);
        setBulkPreview([]);
        await loadAll();
        showToast('Bulk PKR prices updated.');
      }
    }
  }

  return (
    <>
      <header className="bg-background border-b border-border h-[64px] px-lg md:px-xl flex items-center justify-between gap-md">
        <h1 className="font-headline text-title-md text-ink">Catalog &amp; PKR Pricing</h1>
        <div className="flex items-center gap-sm">
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-xs min-h-[40px] px-md rounded-pill border border-border bg-background text-ink font-body text-body-sm font-semibold hover:bg-surface"
          >
            <span>Bulk price update</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setEditing({
                categoryId: categories[0]?.id ?? '1',
                name: '',
                slug: '',
                price: 1000,
                isActive: true,
                isFeatured: false,
              })
            }
            className="inline-flex items-center gap-xs min-h-[40px] px-lg rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold hover:bg-primary-dark"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Add service</span>
          </button>
        </div>
      </header>

      <main className="flex-1 p-lg md:p-xl flex flex-col gap-xl max-w-[1200px]">
        {toast && (
          <div className="rounded-sm bg-primary-tint border border-primary px-lg py-md font-body text-body-sm font-semibold text-primary">
            {toast}
          </div>
        )}

        <section className="bg-background rounded-md border border-border shadow-[0_1px_2px_rgba(15,42,61,0.06)] overflow-hidden">
          <div className="px-lg py-md border-b border-border flex flex-wrap items-center justify-between gap-md">
            <div>
              <h2 className="font-title text-title-md text-ink">Services &amp; PKR Pricing</h2>
              <p className="font-body text-body-sm text-muted">
                Changes publish to the public site within 60 seconds and are recorded in the audit log.
              </p>
            </div>
            <span className="px-md py-xs rounded-pill bg-primary-tint text-primary font-label text-label-md">
              {services.filter((s) => s.isActive).length} active services
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-surface font-label text-label-md text-muted">
                  <th className="py-md px-lg">Service Name</th>
                  <th className="py-md px-md">Category</th>
                  <th className="py-md px-md">Price (PKR)</th>
                  <th className="py-md px-md">Compare-at</th>
                  <th className="py-md px-md">Status</th>
                  <th className="py-md px-lg text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-body text-body-sm">
                {services.map((svc) => (
                  <tr key={svc.id} className="hover:bg-primary-tint/40 h-[48px]">
                    <td className="px-lg font-semibold text-ink">{svc.name}</td>
                    <td className="px-md text-muted">{svc.category?.name}</td>
                    <td className="px-md font-semibold text-ink tabular-nums">{formatPkr(svc.price)}</td>
                    <td className="px-md text-muted tabular-nums">
                      {svc.compareAtPrice ? formatPkr(svc.compareAtPrice) : '—'}
                    </td>
                    <td className="px-md">
                      <span
                        className={`px-sm py-xs rounded-pill font-label text-label-md ${
                          svc.isActive
                            ? 'bg-primary-tint text-success'
                            : 'bg-surface text-muted'
                        }`}
                      >
                        {svc.isActive ? (svc.isFeatured ? 'Active · Featured' : 'Active') : 'Hidden'}
                      </span>
                    </td>
                    <td className="px-lg text-right">
                      <button
                        type="button"
                        onClick={() => setEditing(svc)}
                        className="text-primary font-semibold hover:underline"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Add / Edit Service Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-lg">
          <form
            onSubmit={handleSaveService}
            className="bg-background rounded-md border border-border p-xl w-full max-w-[540px] shadow-[0_8px_24px_rgba(15,42,61,0.18)] flex flex-col gap-md"
          >
            <h2 className="font-headline text-headline-sm-mobile text-ink">
              {editing.id ? 'Edit service' : 'Add new service'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <label className="flex flex-col gap-xs sm:col-span-2">
                <span className="font-label text-label-md text-ink">Service name</span>
                <input
                  type="text"
                  required
                  value={editing.name ?? ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="h-[44px] rounded-sm border border-border px-md text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">Category</span>
                <select
                  value={editing.categoryId ?? ''}
                  onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                  className="h-[44px] rounded-sm border border-border px-md text-body-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">Sample type</span>
                <input
                  type="text"
                  value={editing.sampleType ?? ''}
                  onChange={(e) => setEditing({ ...editing, sampleType: e.target.value })}
                  placeholder="Blood (EDTA)"
                  className="h-[44px] rounded-sm border border-border px-md text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">Price (PKR)</span>
                <input
                  type="number"
                  required
                  min={0}
                  value={editing.price ?? 0}
                  onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                  className="h-[44px] rounded-sm border border-border px-md text-body-sm tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">Compare-at Price</span>
                <input
                  type="number"
                  min={0}
                  value={editing.compareAtPrice ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      compareAtPrice: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="h-[44px] rounded-sm border border-border px-md text-body-sm tabular-nums"
                />
              </label>
              <label className="flex items-center gap-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={editing.isFeatured ?? false}
                  onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })}
                />
                <span className="font-body text-body-sm text-ink">Feature on Home Page</span>
              </label>
            </div>
            <div className="flex justify-end gap-sm pt-md border-t border-border">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[40px] px-lg rounded-pill border border-border text-ink font-body text-body-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-xl rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold hover:bg-primary-dark"
              >
                Save service
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Price Update Modal (ADM-042) */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-lg">
          <div className="bg-background rounded-md border border-border p-xl w-full max-w-[540px] shadow-[0_8px_24px_rgba(15,42,61,0.18)] flex flex-col gap-md">
            <h2 className="font-headline text-headline-sm-mobile text-ink">Bulk Price Update</h2>
            <div className="flex items-end gap-sm">
              <label className="flex flex-col gap-xs flex-1">
                <span className="font-label text-label-md text-ink">Percentage change (%)</span>
                <input
                  type="number"
                  value={bulkPct}
                  onChange={(e) => setBulkPct(e.target.value)}
                  className="h-[44px] rounded-sm border border-border px-md text-body-sm tabular-nums"
                />
              </label>
              <button
                type="button"
                onClick={() => runBulkPrice(true)}
                className="h-[44px] px-lg rounded-pill border border-primary text-primary font-body text-body-sm font-semibold"
              >
                Preview changes
              </button>
            </div>

            {bulkPreview.length > 0 && (
              <div className="max-h-[220px] overflow-y-auto border border-border rounded-sm divide-y divide-border text-body-sm">
                {bulkPreview.map((c) => (
                  <div key={c.id} className="px-md py-xs flex justify-between">
                    <span>{c.name}</span>
                    <span className="tabular-nums">
                      {formatPkr(c.oldPrice)} → <strong>{formatPkr(c.newPrice)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-sm pt-md border-t border-border">
              <button
                type="button"
                onClick={() => {
                  setBulkOpen(false);
                  setBulkPreview([]);
                }}
                className="min-h-[40px] px-lg rounded-pill border border-border text-ink font-body text-body-sm font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                disabled={bulkPreview.length === 0}
                onClick={() => runBulkPrice(false)}
                className="min-h-[40px] px-xl rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold disabled:opacity-45"
              >
                Apply prices
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
