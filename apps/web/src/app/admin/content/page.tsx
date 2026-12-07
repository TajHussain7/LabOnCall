'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { getAdminToken } from '@/lib/admin-auth';

interface ContentBundle {
  settings: {
    announcement?: { text?: string; url?: string; is_active?: boolean };
    booking_rules?: { min_lead_hours?: number; max_days_ahead?: number; same_day_cutoff?: string };
  };
  faqs: Array<{ id: string; question: string; answer: string }>;
  testimonials: Array<{ id: string; authorName: string; body: string; isApproved: boolean }>;
}

export default function AdminContentPage() {
  const [announcementText, setAnnouncementText] = useState(
    'Free home sample collection across Lahore · Same-day reports for routine blood tests',
  );
  const [minLeadHours, setMinLeadHours] = useState('3');
  const [maxDaysAhead, setMaxDaysAhead] = useState('30');
  const [faqs, setFaqs] = useState<ContentBundle['faqs']>([]);
  const [testimonials, setTestimonials] = useState<ContentBundle['testimonials']>([]);
  const [toast, setToast] = useState<string | null>(null);

  async function loadContent() {
    const res = await apiFetch<ContentBundle>('/api/admin/content-bundle', {
      token: getAdminToken(),
    });
    if (res.ok && res.data) {
      if (res.data.settings.announcement?.text) {
        setAnnouncementText(res.data.settings.announcement.text);
      }
      if (res.data.settings.booking_rules?.min_lead_hours !== undefined) {
        setMinLeadHours(String(res.data.settings.booking_rules.min_lead_hours));
      }
      if (res.data.settings.booking_rules?.max_days_ahead !== undefined) {
        setMaxDaysAhead(String(res.data.settings.booking_rules.max_days_ahead));
      }
      setFaqs(res.data.faqs);
      setTestimonials(res.data.testimonials);
    }
  }

  useEffect(() => {
    void loadContent();
  }, []);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    await Promise.all([
      apiFetch('/api/admin/settings/announcement', {
        method: 'PUT',
        token: getAdminToken(),
        body: JSON.stringify({
          value: { text: announcementText, ctaLabel: 'Browse tests', url: '/tests', is_active: true },
        }),
      }),
      apiFetch('/api/admin/settings/booking_rules', {
        method: 'PUT',
        token: getAdminToken(),
        body: JSON.stringify({
          value: {
            min_lead_hours: Number(minLeadHours),
            max_days_ahead: Number(maxDaysAhead),
            same_day_cutoff: '17:00',
            max_items: 20,
            max_patients: 8,
          },
        }),
      }),
    ]);
    setToast('Announcement bar and booking rules published.');
    setTimeout(() => setToast(null), 3500);
  }

  async function toggleTestimonial(id: string, current: boolean) {
    const res = await apiFetch(`/api/admin/testimonials/${id}`, {
      method: 'PATCH',
      token: getAdminToken(),
      body: JSON.stringify({ isApproved: !current }),
    });
    if (res.ok) await loadContent();
  }

  return (
    <>
      <header className="bg-background border-b border-border h-[64px] px-lg md:px-xl flex items-center justify-between gap-md">
        <h1 className="font-headline text-title-md text-ink">Site Content &amp; Rules</h1>
      </header>

      <main className="flex-1 p-lg md:p-xl flex flex-col gap-xl max-w-[1200px]">
        {toast && (
          <div className="rounded-sm bg-primary-tint border border-primary px-lg py-md font-body text-body-sm font-semibold text-primary">
            {toast}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-xl items-start">
          {/* Announcement Bar & Rules */}
          <form
            onSubmit={handleSaveSettings}
            className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-ink">Announcement Bar &amp; Rules</h2>
              <span className="px-sm py-xs rounded-pill bg-primary-tint text-success font-label text-label-md">
                Live
              </span>
            </div>
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-ink">Announcement text</span>
              <input
                type="text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                className="h-[44px] rounded-sm border border-border bg-background px-md text-body-sm text-ink"
              />
            </label>
            <div className="grid grid-cols-2 gap-md">
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">Min lead time (hours)</span>
                <input
                  type="number"
                  value={minLeadHours}
                  onChange={(e) => setMinLeadHours(e.target.value)}
                  className="h-[44px] rounded-sm border border-border bg-background px-md text-body-sm text-ink tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">Max days ahead</span>
                <input
                  type="number"
                  value={maxDaysAhead}
                  onChange={(e) => setMaxDaysAhead(e.target.value)}
                  className="h-[44px] rounded-sm border border-border bg-background px-md text-body-sm text-ink tabular-nums"
                />
              </label>
            </div>
            <button
              type="submit"
              className="self-start min-h-[44px] px-xl rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold hover:bg-primary-dark"
            >
              Save &amp; publish
            </button>
          </form>

          {/* Testimonials Approval */}
          <section className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-md">
            <h2 className="font-title text-title-md text-ink">Patient Testimonials</h2>
            <ul className="divide-y divide-border text-body-sm">
              {testimonials.map((t) => (
                <li key={t.id} className="py-sm flex items-start justify-between gap-md">
                  <div>
                    <p className="font-semibold text-ink">{t.authorName}</p>
                    <p className="text-muted line-clamp-2">{t.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleTestimonial(t.id, t.isApproved)}
                    className={`shrink-0 px-md py-xs rounded-pill font-label text-label-md ${
                      t.isApproved ? 'bg-primary-tint text-success' : 'bg-surface text-muted'
                    }`}
                  >
                    {t.isApproved ? 'Approved' : 'Hidden'}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* FAQs Overview */}
        <section className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-md">
          <h2 className="font-title text-title-md text-ink">Published FAQs ({faqs.length})</h2>
          <ul className="divide-y divide-border text-body-sm">
            {faqs.map((f) => (
              <li key={f.id} className="py-sm">
                <p className="font-semibold text-ink">{f.question}</p>
                <p className="text-muted">{f.answer}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
