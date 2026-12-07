'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  formatPkr,
  getKarachiToday,
  isValidPkPhone,
} from '@laboncall/shared';
import { useBasket } from '@/lib/basket';
import { apiFetch, fetchAvailableSlots, fetchPublicAreas } from '@/lib/api';
import type { AvailableSlot, PublicArea } from '@/lib/types';

interface PatientDraft {
  name: string;
  age: string;
  gender: 'male' | 'female' | 'other';
}

interface UploadedPrescription {
  name: string;
  storageKey: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  sizeBytes: number;
}

export default function BookingFormPage() {
  const router = useRouter();
  const { items, removeItem, subtotal, clearBasket } = useBasket();

  const [areas, setAreas] = useState<PublicArea[]>([]);
  const [defaultFee, setDefaultFee] = useState(0);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [areaId, setAreaId] = useState('');
  const [landmark, setLandmark] = useState('');
  const [addressLine, setAddressLine] = useState('');

  const todayStr = getKarachiToday();
  const [date, setDate] = useState(todayStr);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [slotsClosedReason, setSlotsClosedReason] = useState<string | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotId, setSlotId] = useState('');

  const [patients, setPatients] = useState<PatientDraft[]>([
    { name: '', age: '', gender: 'female' },
  ]);
  const [notes, setNotes] = useState('');
  const [prescriptions, setPrescriptions] = useState<UploadedPrescription[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [consent, setConsent] = useState(true);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchPublicAreas().then((data) => {
      setAreas(data.areas);
      setDefaultFee(data.defaultFee);
      if (data.areas.length > 0 && !areaId) {
        setAreaId(data.areas[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    setSlotsLoading(true);
    setSlotsClosedReason(null);
    fetchAvailableSlots(date)
      .then((res) => {
        if (cancelled) return;
        setSlots(res.slots);
        if (res.isClosed) {
          setSlotsClosedReason(res.closureReason ?? 'Selected date is unavailable.');
          setSlotId('');
        } else if (res.slots.length > 0) {
          setSlotId((prev) => (res.slots.some((s) => s.id === prev) ? prev : res.slots[0].id));
        } else {
          setSlotId('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSlots([]);
          setSlotsClosedReason('Could not load live slots. Check your connection.');
        }
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  // Keep Patient 1 synced with fullName if patient 1 hasn't been customized yet
  useEffect(() => {
    if (patients.length === 1 && !patients[0].name && fullName) {
      setPatients([{ ...patients[0], name: fullName }]);
    }
  }, [fullName]);

  const selectedArea = areas.find((a) => a.id === areaId);
  const collectionFee = selectedArea ? selectedArea.effectiveFee : defaultFee;
  const effectiveSubtotal = subtotal * Math.max(1, patients.length);
  const grandTotal = effectiveSubtotal + collectionFee;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (prescriptions.length >= 3) {
      setErrorMsg('Maximum 3 prescription files allowed.');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'] as const;
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      setErrorMsg('Prescription must be JPG, PNG, or PDF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Prescription file must be 5 MB or smaller.');
      return;
    }

    setUploadingFile(true);
    setErrorMsg(null);
    try {
      const signRes = await apiFetch<{
        storageKey: string;
        signedUrl: string | null;
        configured: boolean;
      }>('/api/public/uploads/prescription', {
        method: 'POST',
        body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size }),
      });

      if (!signRes.ok || !signRes.data) {
        throw new Error(signRes.error?.message ?? 'Could not prepare upload.');
      }

      if (signRes.data.configured && signRes.data.signedUrl) {
        const putRes = await fetch(signRes.data.signedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!putRes.ok) throw new Error('File upload failed.');
      }

      setPrescriptions((prev) => [
        ...prev,
        {
          name: file.name,
          storageKey: signRes.data!.storageKey,
          mimeType: file.type as UploadedPrescription['mimeType'],
          sizeBytes: file.size,
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not upload prescription.');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  }

  function addPatient() {
    if (patients.length >= 8) return;
    setPatients((prev) => [...prev, { name: '', age: '', gender: 'female' }]);
  }

  function removePatient(idx: number) {
    if (patients.length <= 1) return;
    setPatients((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});

    if (items.length === 0) {
      setErrorMsg('Please add at least one test or package before booking.');
      return;
    }
    if (!isValidPkPhone(phone)) {
      setFieldErrors({ 'contact.phone': 'Enter an 11-digit mobile number, like 0300 1234567.' });
      setErrorMsg('Enter an 11-digit mobile number, like 0300 1234567.');
      return;
    }
    if (!slotId) {
      setErrorMsg('Please choose an available date and time slot.');
      return;
    }

    setSubmitting(true);
    try {
      const patientIndexes = patients.map((_, i) => i);
      const res = await apiFetch<{ reference: string; total: number }>('/api/public/bookings', {
        method: 'POST',
        body: JSON.stringify({
          contact: { name: fullName, phone, email: email || null },
          address: { areaId: Number(areaId), line: addressLine, landmark: landmark || null },
          schedule: { date, slotId: Number(slotId) },
          patients: patients.map((p) => ({
            name: p.name || fullName,
            age: p.age ? Number(p.age) : null,
            gender: p.gender,
          })),
          items: items.map((i) => ({
            type: i.type,
            id: Number(i.id),
            patientIndexes,
          })),
          notes: notes || null,
          prescriptionFiles: prescriptions.map(({ storageKey, mimeType, sizeBytes }) => ({
            storageKey,
            mimeType,
            sizeBytes,
          })),
          consent,
          website: honeypot,
        }),
      });

      if (!res.ok || !res.data) {
        if (res.error?.fields) setFieldErrors(res.error.fields);
        setErrorMsg(res.error?.message ?? 'Could not complete your booking. Please check your details.');
        return;
      }

      const ref = res.data.reference;
      clearBasket();
      router.push(`/track?ref=${encodeURIComponent(ref)}&phone=${encodeURIComponent(phone)}`);
    } catch {
      setErrorMsg('Unable to reach the booking server. Please check your connection or call 042 111 522 662.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-surface py-2xl md:py-3xl min-h-[80vh]">
      <div className="max-w-[1200px] mx-auto px-lg md:px-xl">
        <div className="mb-xl flex flex-wrap items-center justify-between gap-md">
          <div>
            <p className="font-label text-label-md uppercase text-primary">
              Home visit booking · Lahore only
            </p>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-ink mt-xs">
              Book your home sample collection
            </h1>
          </div>
          <span className="font-label text-label-md text-primary bg-primary-tint px-md py-xs rounded-pill">
            No account needed
          </span>
        </div>

        {errorMsg && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-xl rounded-md border border-danger bg-accent-tint p-lg flex items-start gap-md text-danger"
          >
            <span className="material-symbols-outlined text-[22px] shrink-0" aria-hidden="true">
              error
            </span>
            <p className="font-body text-body-md font-medium">{errorMsg}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2xl items-start">
          {/* Left Single-Column 6-Section Form (PUB-032 to PUB-039) */}
          <form id="booking-form" onSubmit={handleSubmit} className="lg:col-span-8 flex flex-col gap-xl">
            {/* Honeypot */}
            <input
              type="text"
              name="website"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            {/* 1. Your Tests */}
            <section className="bg-background rounded-md border border-border p-xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-md">
              <div className="flex items-center justify-between gap-md">
                <h2 className="font-headline text-headline-sm-mobile text-ink">1. Selected tests</h2>
                <Link href="/tests" className="font-body text-body-sm font-semibold text-primary hover:underline">
                  + Add more tests
                </Link>
              </div>

              {items.length === 0 ? (
                <div className="py-lg text-center rounded-sm bg-surface border border-border p-lg">
                  <p className="font-body text-body-md text-muted mb-md">
                    No tests selected yet. Add tests or packages to proceed.
                  </p>
                  <Link
                    href="/tests"
                    className="inline-flex items-center justify-center min-h-[44px] px-xl rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold"
                  >
                    Browse tests
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {items.map((item) => (
                    <li key={`${item.type}-${item.id}`} className="py-md flex items-center justify-between gap-md">
                      <div>
                        <p className="font-body text-body-md font-semibold text-ink">{item.name}</p>
                        <p className="font-body text-body-sm text-muted">
                          {item.subtitle ?? 'Lab test'} · {patients.length} patient{patients.length > 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-sm">
                        <span className="font-price text-body-md font-bold text-ink tabular-nums">
                          {formatPkr(item.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.type, item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="w-9 h-9 rounded-pill text-muted hover:text-danger hover:bg-accent-tint flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 2. Contact Details */}
            <section className="bg-background rounded-md border border-border p-xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
              <h2 className="font-headline text-headline-sm-mobile text-ink">2. Contact details</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
                <label className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-ink">Full name (required)</span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ayesha Khan"
                    className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                  />
                  {fieldErrors['contact.name'] && (
                    <span className="text-body-sm text-danger">{fieldErrors['contact.name']}</span>
                  )}
                </label>

                <label className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-ink">Mobile number (required)</span>
                  <input
                    type="tel"
                    required
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300 1234567"
                    className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                  />
                  <span className="font-body text-body-sm text-muted">
                    We&apos;ll call within 15 minutes to confirm.
                  </span>
                  {fieldErrors['contact.phone'] && (
                    <span className="text-body-sm text-danger">{fieldErrors['contact.phone']}</span>
                  )}
                </label>
              </div>

              <label className="flex flex-col gap-xs max-w-md">
                <span className="font-label text-label-md text-ink">Email address (optional)</span>
                <input
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ayesha@example.com"
                  className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                />
              </label>
            </section>

            {/* 3. Lahore Address (BIZ-001) */}
            <section className="bg-background rounded-md border border-border p-xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
              <h2 className="font-headline text-headline-sm-mobile text-ink">3. Home address in Lahore</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
                <label className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-ink">Lahore area (required)</span>
                  <select
                    required
                    value={areaId}
                    onChange={(e) => setAreaId(e.target.value)}
                    className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                  >
                    <option value="">Select your Lahore area</option>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.effectiveFee > 0 ? ` (+${formatPkr(a.effectiveFee)})` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-ink">Nearest landmark (optional)</span>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="e.g. Near Phase 5 Park / Masjid"
                    className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">House &amp; street address (required)</span>
                <input
                  type="text"
                  required
                  minLength={10}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="House 14, Street 6, Block C"
                  className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                />
                {fieldErrors['address.line'] && (
                  <span className="text-body-sm text-danger">{fieldErrors['address.line']}</span>
                )}
              </label>
            </section>

            {/* 4. Date & Time Slot (BIZ-004) */}
            <section className="bg-background rounded-md border border-border p-xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
              <h2 className="font-headline text-headline-sm-mobile text-ink">4. Preferred date &amp; time slot</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-lg items-start">
                <label className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-ink">Collection date (required)</span>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-[48px] w-full rounded-sm border border-border bg-background px-lg text-body-md text-ink focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                  />
                </label>

                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-ink">Available time slots (required)</span>
                  {slotsLoading ? (
                    <p className="font-body text-body-sm text-muted py-sm">Checking Lahore collector slots...</p>
                  ) : slotsClosedReason || slots.length === 0 ? (
                    <p className="font-body text-body-sm text-warning bg-accent-tint p-md rounded-sm">
                      {slotsClosedReason ?? 'No slots remaining on this date. Please select tomorrow or another day.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-sm">
                      {slots.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSlotId(s.id)}
                          className={
                            slotId === s.id
                              ? 'min-h-[48px] px-md rounded-sm border-2 border-primary bg-primary-tint text-primary font-body text-body-sm font-semibold tabular-nums'
                              : 'min-h-[48px] px-md rounded-sm border border-border bg-background text-ink font-body text-body-sm font-medium hover:border-primary tabular-nums'
                          }
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 5. Patient Details (BIZ-007) */}
            <section className="bg-background rounded-md border border-border p-xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <h2 className="font-headline text-headline-sm-mobile text-ink">5. Patient details</h2>
                <div className="flex items-center gap-md">
                  <span className="font-body text-body-sm text-muted">Up to 8 patients per visit</span>
                  {patients.length < 8 && (
                    <button
                      type="button"
                      onClick={addPatient}
                      className="font-body text-body-sm font-semibold text-primary hover:underline"
                    >
                      + Add family member
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-md">
                {patients.map((patient, idx) => (
                  <div
                    key={idx}
                    className="rounded-sm border border-border bg-surface p-lg grid grid-cols-1 sm:grid-cols-3 gap-md relative"
                  >
                    <label className="flex flex-col gap-xs">
                      <span className="font-label text-label-md text-ink">
                        Patient {idx + 1} name (required)
                      </span>
                      <input
                        type="text"
                        required
                        value={patient.name}
                        onChange={(e) => {
                          const next = [...patients];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setPatients(next);
                        }}
                        placeholder="Full name"
                        className="h-[48px] w-full rounded-sm border border-border bg-background px-md text-body-md text-ink"
                      />
                    </label>

                    <label className="flex flex-col gap-xs">
                      <span className="font-label text-label-md text-ink">Age (years)</span>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={patient.age}
                        onChange={(e) => {
                          const next = [...patients];
                          next[idx] = { ...next[idx], age: e.target.value };
                          setPatients(next);
                        }}
                        placeholder="e.g. 34"
                        className="h-[48px] w-full rounded-sm border border-border bg-background px-md text-body-md text-ink tabular-nums"
                      />
                    </label>

                    <div className="flex items-end gap-sm">
                      <label className="flex flex-col gap-xs flex-1">
                        <span className="font-label text-label-md text-ink">Gender</span>
                        <select
                          value={patient.gender}
                          onChange={(e) => {
                            const next = [...patients];
                            next[idx] = {
                              ...next[idx],
                              gender: e.target.value as PatientDraft['gender'],
                            };
                            setPatients(next);
                          }}
                          className="h-[48px] w-full rounded-sm border border-border bg-background px-md text-body-md text-ink"
                        >
                          <option value="female">Female</option>
                          <option value="male">Male</option>
                          <option value="other">Other</option>
                        </select>
                      </label>
                      {patients.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePatient(idx)}
                          aria-label={`Remove patient ${idx + 1}`}
                          className="h-[48px] w-[44px] rounded-sm border border-border bg-background text-danger hover:bg-accent-tint flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[20px]">delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 6. Notes, Prescription & Consent (BIZ-013, PUB-039) */}
            <section className="bg-background rounded-md border border-border p-xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
              <h2 className="font-headline text-headline-sm-mobile text-ink">
                6. Notes &amp; prescription (optional)
              </h2>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-ink">Instructions for the collector</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Please ring the side gate bell."
                  className="w-full rounded-sm border border-border bg-background p-md text-body-md text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                />
              </label>

              <div className="rounded-sm border border-dashed border-border bg-surface p-lg flex flex-wrap items-center justify-between gap-md">
                <div className="flex items-center gap-md">
                  <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                    upload_file
                  </span>
                  <div>
                    <p className="font-body text-body-sm font-semibold text-ink">
                      Upload doctor&apos;s prescription (optional)
                    </p>
                    <p className="font-body text-body-sm text-muted">
                      JPG, PNG, or PDF · Max 5 MB each (up to 3 files)
                    </p>
                  </div>
                </div>
                <label className="cursor-pointer inline-flex items-center justify-center min-h-[44px] px-lg rounded-pill border border-primary text-primary font-body text-body-sm font-semibold hover:bg-primary-tint shrink-0">
                  <span>{uploadingFile ? 'Uploading...' : 'Choose file'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    onChange={handleFileSelect}
                    disabled={uploadingFile}
                    className="sr-only"
                  />
                </label>
              </div>

              {prescriptions.length > 0 && (
                <ul className="flex flex-wrap gap-sm">
                  {prescriptions.map((p, idx) => (
                    <li
                      key={p.storageKey}
                      className="inline-flex items-center gap-xs px-md py-xs rounded-pill bg-primary-tint text-primary font-body text-body-sm"
                    >
                      <span>{p.name}</span>
                      <button
                        type="button"
                        onClick={() => setPrescriptions((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${p.name}`}
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <label className="flex items-start gap-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  required
                  className="mt-xs h-5 w-5 rounded border-border text-primary focus:ring-primary"
                />
                <span className="font-body text-body-sm text-ink">
                  I agree to Lab on Call&apos;s{' '}
                  <Link href="/privacy" className="text-primary underline">
                    Privacy Policy
                  </Link>{' '}
                  and{' '}
                  <Link href="/terms" className="text-primary underline">
                    Terms
                  </Link>{' '}
                  for home sample collection.
                </span>
              </label>
            </section>

            <button
              type="submit"
              disabled={submitting}
              className="lg:hidden w-full min-h-[48px] rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md hover:bg-accent-dark disabled:opacity-45"
            >
              {submitting ? 'Submitting...' : `Submit booking · ${formatPkr(grandTotal)}`}
            </button>
          </form>

          {/* Right Sticky Summary Card */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <div className="bg-background rounded-md border border-border p-xl shadow-[0_8px_24px_rgba(15,42,61,0.12)] flex flex-col gap-lg">
              <h2 className="font-headline text-headline-sm-mobile text-ink">Booking summary</h2>
              <div className="flex flex-col gap-sm text-body-sm border-b border-border pb-md">
                <div className="flex items-center justify-between">
                  <span className="text-muted">
                    Tests subtotal ({items.length} item{items.length === 1 ? '' : 's'} × {patients.length})
                  </span>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatPkr(effectiveSubtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Lahore home collection</span>
                  <span className="font-semibold text-success tabular-nums">
                    {collectionFee === 0 ? 'Free (Rs. 0)' : formatPkr(collectionFee)}
                  </span>
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-title text-title-md text-ink">Total (pay at visit)</span>
                <span className="font-price text-headline-sm text-ink tabular-nums">
                  {formatPkr(grandTotal)}
                </span>
              </div>
              <button
                type="submit"
                form="booking-form"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center min-h-[48px] px-xl rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md hover:bg-accent-dark disabled:opacity-45"
              >
                {submitting ? 'Submitting booking...' : 'Submit booking'}
              </button>
              <p className="font-body text-body-sm text-muted text-center">
                No advance payment. Pay cash or mobile wallet when our collector visits.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
