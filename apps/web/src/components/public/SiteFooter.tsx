import React from 'react';
import Link from 'next/link';
import type { PublicSettings } from '@/lib/types';

export function SiteFooter({ settings }: { settings?: PublicSettings }) {
  const business = settings?.business;
  const phoneDisplay = business?.phoneDisplay ?? '+92 42 111 522 662';
  const phoneHref = `tel:${business?.phone ?? '+9242111522662'}`;
  const whatsappDisplay = business?.whatsappDisplay ?? '+92 300 1234567';
  const whatsappClean = (business?.whatsapp ?? '+923001234567').replace(/\D/g, '');
  const whatsappHref = `https://wa.me/${whatsappClean}?text=${encodeURIComponent(
    'Hi Lab on Call, I would like to book a home test in Lahore.',
  )}`;

  return (
    <>
      <footer className="bg-ink text-on-ink py-3xl pb-[96px] md:pb-3xl">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2xl pb-2xl border-b border-on-ink/15">
          <div className="flex flex-col gap-sm">
            <div className="flex items-center gap-sm">
              <div className="w-[32px] h-[32px] rounded-sm bg-primary text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  biotech
                </span>
              </div>
              <span className="font-headline text-title-md text-on-ink">
                {business?.name ?? 'Lab on Call'}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-ink/80">
              {business?.tagline ?? 'Your lab, at your door.'} Serving Lahore with reliable home sample collection and fast digital reports.
            </p>
          </div>

          <div>
            <h3 className="font-title text-body-md font-semibold text-on-ink mb-md">Quick links</h3>
            <ul className="flex flex-col gap-sm font-body text-body-sm text-on-ink/80">
              <li>
                <Link href="/tests" className="hover:text-on-ink">
                  Lab Tests
                </Link>
              </li>
              <li>
                <Link href="/packages" className="hover:text-on-ink">
                  Health Packages
                </Link>
              </li>
              <li>
                <Link href="/#how-it-works" className="hover:text-on-ink">
                  How It Works
                </Link>
              </li>
              <li>
                <Link href="/track" className="hover:text-on-ink">
                  Track Booking
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-on-ink">
                  About Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-title text-body-md font-semibold text-on-ink mb-md">Popular tests</h3>
            <ul className="flex flex-col gap-sm font-body text-body-sm text-on-ink/80">
              <li>
                <Link href="/tests/hba1c-sugar-average-test" className="hover:text-on-ink">
                  HbA1c (Sugar Average)
                </Link>
              </li>
              <li>
                <Link href="/tests/cbc-complete-blood-count" className="hover:text-on-ink">
                  CBC (Complete Blood Count)
                </Link>
              </li>
              <li>
                <Link href="/tests/lipid-profile-cholesterol-panel" className="hover:text-on-ink">
                  Lipid Profile
                </Link>
              </li>
              <li>
                <Link href="/packages" className="hover:text-on-ink">
                  Senior Citizen Care
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-title text-body-md font-semibold text-on-ink mb-md">Contact Lahore</h3>
            <ul className="flex flex-col gap-sm font-body text-body-sm text-on-ink/80">
              <li className="tabular-nums">Phone: {phoneDisplay}</li>
              <li className="tabular-nums">WhatsApp: {whatsappDisplay}</li>
              <li>Email: {business?.email ?? 'care@laboncall.pk'}</li>
              <li>Hours: {business?.hours ?? 'Mon–Sun 7:00 AM – 10:00 PM'}</li>
            </ul>
          </div>
        </div>

        <div className="max-w-[1200px] mx-auto px-lg md:px-xl pt-xl flex flex-wrap items-center justify-between gap-md font-body text-body-sm text-on-ink/75">
          <span>© 2026 Lab on Call · Serving Lahore</span>
          <div className="flex items-center gap-lg">
            <Link href="/privacy" className="hover:text-on-ink">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-on-ink">
              Terms
            </Link>
            <Link href="/refund-cancellation" className="hover:text-on-ink">
              Refund &amp; Cancellation
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Helper (PUB-005) */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="hidden md:flex fixed bottom-xl right-xl z-40 w-[56px] h-[56px] rounded-pill bg-success text-on-success shadow-[0_8px_24px_rgba(15,42,61,0.18)] items-center justify-center transition-transform duration-fast hover:scale-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35"
      >
        <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
          chat
        </span>
      </a>

      {/* Mobile Sticky Bottom Bar (PUB-004, Style Guide §7.11) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-background border-t border-border px-lg py-sm flex items-center gap-sm shadow-[0_-4px_16px_rgba(15,42,61,0.08)]">
        <a
          href={phoneHref}
          className="flex-1 min-h-[44px] rounded-pill border-[1.5px] border-primary bg-background text-primary font-body text-body-sm font-semibold inline-flex items-center justify-center gap-xs"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            call
          </span>
          <span>Call</span>
        </a>
        <Link
          href="/book"
          className="flex-1 min-h-[44px] rounded-pill bg-accent text-on-accent font-body text-body-sm font-semibold inline-flex items-center justify-center gap-xs"
        >
          <span>Book now</span>
        </Link>
      </div>
    </>
  );
}
