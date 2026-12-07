'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  BookingStatus,
  STATUS_META,
  formatDisplayDate,
  formatPkr,
} from '@laboncall/shared';
import { apiFetch } from '@/lib/api';

interface TrackResult {
  reference: string;
  status: BookingStatus;
  contactName: string;
  areaName: string;
  addressLine: string;
  scheduledDate: string;
  slotLabel: string;
  total: number;
  patientCount: number;
  items: Array<{ name: string; unitPrice: number; quantity: number }>;
  history: Array<{ status: BookingStatus; note?: string | null; at: string }>;
}

function TrackPageInner() {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get('ref') ?? '';
  const initialPhone = searchParams.get('phone') ?? '';

  const [reference, setReference] = useState(initialRef);
  const [phone, setPhone] = useState(initialPhone);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function lookupBooking(refVal: string, phoneVal: string) {
    if (!refVal.trim() || !phoneVal.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<TrackResult>('/api/public/bookings/track', {
        method: 'POST',
        body: JSON.stringify({ reference: refVal.trim(), phone: phoneVal.trim() }),
      });
      if (!res.ok || !res.data) {
        setResult(null);
        setErrorMsg(res.error?.message ?? 'Booking not found.');
        return;
      }
      setResult(res.data);
    } catch {
      setErrorMsg('Unable to check status right now. Please call 042 111 522 662.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialRef && initialPhone) {
      void lookupBooking(initialRef, initialPhone);
    }
  }, [initialRef, initialPhone]);

  const activeRef = result?.reference || initialRef;
  const statusMeta = result ? STATUS_META[result.status] : STATUS_META.pending;

  return (
    <div className="bg-surface py-2xl md:py-3xl min-h-[75vh]">
      <div className="max-w-[1200px] mx-auto px-lg md:px-xl grid grid-cols-1 lg:grid-cols-12 gap-2xl items-start">
        {/* Left: Confirmation Card (PUB-040) */}
        <section className="lg:col-span-7 bg-background rounded-md border border-border p-xl md:p-2xl shadow-[0_8px_24px_rgba(15,42,61,0.12)] flex flex-col gap-xl">
          <div className="flex items-start gap-md">
            <div className="w-[52px] h-[52px] rounded-pill bg-success text-on-success flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                check_circle
              </span>
            </div>
            <div>
              <p className="font-label text-label-md uppercase text-success">
                {activeRef ? 'Booking received' : 'Lab on Call tracking'}
              </p>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-md text-ink mt-xs">
                {result
                  ? `Thank you, ${result.contactName.split(' ')[0]}. Your request is in.`
                  : activeRef
                    ? 'Thank you. Your booking request is in.'
                    : 'Track your Lahore home sample collection'}
              </h1>
              <p className="font-body text-body-md text-muted mt-xs">
                {activeRef
                  ? 'Keep your reference number handy. Our Lahore support team confirms every booking within 15 minutes.'
                  : 'Enter your booking reference (e.g. LOC-261210-0007) and mobile number on the right to see live updates.'}
              </p>
            </div>
          </div>

          {activeRef && (
            <div className="rounded-md bg-primary-tint border border-border p-lg flex flex-wrap items-center justify-between gap-md">
              <div>
                <p className="font-label text-label-md text-primary">Booking reference number</p>
                <p className="font-headline text-headline-md text-ink tabular-nums mt-xs">{activeRef}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeRef).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-xs min-h-[44px] px-lg rounded-pill bg-background border border-primary text-primary font-body text-body-sm font-semibold hover:bg-surface"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  content_copy
                </span>
                <span>{copied ? 'Copied!' : 'Copy reference'}</span>
              </button>
            </div>
          )}

          {result && (
            <div className="border-t border-border pt-lg grid grid-cols-1 sm:grid-cols-2 gap-lg text-body-sm">
              <div>
                <p className="font-label text-label-md text-muted">Collection slot</p>
                <p className="font-body text-body-md font-semibold text-ink mt-xs">
                  {formatDisplayDate(result.scheduledDate)} · {result.slotLabel}
                </p>
                <p className="text-muted">
                  {result.areaName}, {result.addressLine}
                </p>
              </div>
              <div>
                <p className="font-label text-label-md text-muted">Tests &amp; payment</p>
                <p className="font-body text-body-md font-semibold text-ink mt-xs">
                  {result.items.map((i) => i.name).join(' + ')} ({result.patientCount} patient
                  {result.patientCount > 1 ? 's' : ''})
                </p>
                <p className="text-muted tabular-nums">
                  Total: {formatPkr(result.total)} · Pay at visit
                </p>
              </div>
            </div>
          )}

          <div className="border-t border-border pt-lg flex flex-col gap-md">
            <h2 className="font-title text-title-md text-ink">What happens next</h2>
            <ol className="flex flex-col gap-md">
              <li className="flex items-start gap-md">
                <span className="w-8 h-8 rounded-pill bg-primary text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                  1
                </span>
                <div>
                  <p className="font-body text-body-md font-semibold text-ink">
                    We call you within 15 minutes
                  </p>
                  <p className="font-body text-body-sm text-muted">
                    Our coordinator confirms your Lahore address and any fasting notes.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-md">
                <span className="w-8 h-8 rounded-pill bg-primary-tint text-primary flex items-center justify-center font-label text-label-md shrink-0">
                  2
                </span>
                <div>
                  <p className="font-body text-body-md font-semibold text-ink">
                    Collector visits your doorstep
                  </p>
                  <p className="font-body text-body-sm text-muted">
                    Our phlebotomist collects your sample and accepts cash or mobile wallet.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-md">
                <span className="w-8 h-8 rounded-pill bg-primary-tint text-primary flex items-center justify-center font-label text-label-md shrink-0">
                  3
                </span>
                <div>
                  <p className="font-body text-body-md font-semibold text-ink">
                    Digital report on WhatsApp
                  </p>
                  <p className="font-body text-body-sm text-muted">
                    Verified PDF report delivered straight to your phone.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center gap-md pt-sm">
            <a
              href="https://wa.me/923001234567"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-sm min-h-[48px] px-xl rounded-pill bg-success text-on-success font-body font-semibold text-body-md"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                chat
              </span>
              <span>Chat on WhatsApp</span>
            </a>
            <Link
              href="/"
              className="inline-flex items-center gap-sm min-h-[48px] px-xl rounded-pill border border-border text-ink font-body font-semibold text-body-md hover:bg-surface"
            >
              <span>Back to Home</span>
            </Link>
          </div>
        </section>

        {/* Right: Track Booking Lookup (PUB-042) */}
        <aside
          id="track-booking"
          className="lg:col-span-5 bg-background rounded-md border border-border p-xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg"
        >
          <div>
            <h2 className="font-headline text-headline-sm-mobile text-ink">Track a booking</h2>
            <p className="font-body text-body-sm text-muted mt-xs">
              Enter your reference number and mobile number to check live status.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookupBooking(reference, phone);
            }}
            className="flex flex-col gap-md"
          >
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-ink">Reference number</span>
              <input
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="LOC-261210-0007"
                className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-ink">Mobile number</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0300 1234567"
                className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink tabular-nums"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-pill bg-primary text-on-primary font-body font-semibold text-body-md hover:bg-primary-dark disabled:opacity-45"
            >
              {loading ? 'Checking...' : 'Check booking status'}
            </button>
          </form>

          {errorMsg && (
            <p className="font-body text-body-sm text-danger bg-accent-tint p-md rounded-sm">
              {errorMsg}
            </p>
          )}

          {result && (
            <div className="border-t border-border pt-lg flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-muted">Current status</span>
                <span className="inline-flex items-center px-md py-xs rounded-pill bg-primary-tint text-primary font-label text-label-md">
                  {statusMeta.label}
                </span>
              </div>
              <ul className="flex flex-col gap-sm text-body-sm">
                {result.history.map((h, i) => (
                  <li key={i} className="flex items-center justify-between text-ink">
                    <span className="flex items-center gap-xs font-semibold">
                      <span className="w-2.5 h-2.5 rounded-pill bg-primary" />
                      {STATUS_META[h.status]?.label ?? h.status}
                    </span>
                    <span className="text-muted tabular-nums">
                      {new Date(h.at).toLocaleString('en-GB', {
                        timeZone: 'Asia/Karachi',
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="py-3xl text-center text-muted">Loading booking tracker...</div>}>
      <TrackPageInner />
    </Suspense>
  );
}
