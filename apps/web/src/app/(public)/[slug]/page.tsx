import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { apiFetch } from '@/lib/api';

const FALLBACK_PAGES: Record<string, { title: string; body: string }> = {
  about: {
    title: 'About Lab on Call Lahore',
    body: 'Lab on Call brings verified diagnostic lab testing to homes across Lahore. Our trained phlebotomists use sealed single-use collection kits and temperature-controlled transport so families and senior citizens never have to wait in clinic queues.',
  },
  contact: {
    title: 'Contact Lab on Call Lahore',
    body: 'Call us daily from 7:00 AM to 10:00 PM at +92 42 111 522 662 or WhatsApp +92 300 1234567. Serving all major Lahore neighbourhoods.',
  },
  privacy: {
    title: 'Privacy Policy',
    body: 'We collect only the personal and patient details needed to perform home sample collection and deliver your diagnostic report. Prescriptions and patient records are stored privately and never shared with third parties.',
  },
  terms: {
    title: 'Terms of Service',
    body: 'Home sample collection is available within active Lahore service areas. All prices are shown in whole PKR and confirmed before sample collection.',
  },
  'refund-cancellation': {
    title: 'Cancellation & Refund Policy',
    body: 'You may reschedule or cancel free of charge any time before the collector is dispatched. Once a collector is on the way, please call our support line immediately.',
  },
};

export default async function CmsStaticPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let pageData: { title: string; body: string } | null = null;
  try {
    const res = await apiFetch<{ title: string; body: string }>(
      `/api/public/pages/${encodeURIComponent(slug)}`,
      { revalidate: 60 },
    );
    if (res.ok && res.data) pageData = res.data;
  } catch {
    // Fallback
  }
  if (!pageData) pageData = FALLBACK_PAGES[slug] ?? null;
  if (!pageData) notFound();

  return (
    <div className="bg-surface py-3xl min-h-[65vh]">
      <div className="max-w-[840px] mx-auto px-lg md:px-xl">
        <nav aria-label="Breadcrumb" className="font-body text-body-sm text-muted flex items-center gap-xs mb-lg">
          <Link href="/" className="hover:text-primary">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-ink font-medium">{pageData.title}</span>
        </nav>

        <article className="bg-background rounded-md border border-border p-xl md:p-2xl shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-ink">
            {pageData.title}
          </h1>
          <div className="font-body text-body-md text-muted whitespace-pre-line leading-relaxed">
            {pageData.body}
          </div>
          <div className="pt-lg border-t border-border flex flex-wrap gap-md">
            <Link
              href="/tests"
              className="inline-flex items-center justify-center min-h-[44px] px-xl rounded-pill bg-accent text-on-accent font-body text-body-sm font-semibold hover:bg-accent-dark"
            >
              Book a home test
            </Link>
            <a
              href="tel:+9242111522662"
              className="inline-flex items-center justify-center min-h-[44px] px-xl rounded-pill border border-primary text-primary font-body text-body-sm font-semibold hover:bg-primary-tint"
            >
              Call 042 111 522 662
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
