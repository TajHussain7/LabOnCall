import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatPkr } from '@laboncall/shared';
import { fetchHomeBundle, fetchPublicServiceBySlug } from '@/lib/api';
import { AddToBookingDetailButton } from './AddToBookingDetailButton';

export const revalidate = 60;

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [detail, bundle] = await Promise.all([fetchPublicServiceBySlug(slug), fetchHomeBundle()]);
  if (!detail) notFound();

  const { service, related } = detail;
  const savings =
    service.compareAtPrice && service.compareAtPrice > service.price
      ? service.compareAtPrice - service.price
      : 0;
  const discountPct =
    savings > 0 && service.compareAtPrice
      ? Math.round((savings / service.compareAtPrice) * 100)
      : null;

  const whatsappDisplay = bundle.settings.business?.whatsappDisplay ?? '0300 1234567';
  const whatsappHref = `tel:${bundle.settings.business?.whatsapp ?? '+923001234567'}`;

  return (
    <div className="py-2xl md:py-3xl bg-background">
      <div className="max-w-[1200px] mx-auto px-lg md:px-xl flex flex-col gap-2xl">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="font-body text-body-sm text-muted flex items-center gap-xs">
          <Link href="/" className="hover:text-primary">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/tests" className="hover:text-primary">
            Lab Tests
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-ink font-medium">{service.name}</span>
        </nav>

        {/* Main Detail Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2xl items-start">
          {/* Left Content */}
          <div className="lg:col-span-7 flex flex-col gap-xl">
            <div className="flex flex-col gap-sm">
              <div className="flex items-center gap-sm">
                <span className="inline-flex items-center px-md py-xs rounded-pill bg-primary-tint text-primary font-label text-label-md">
                  {service.category?.name ?? 'Lab Test'}
                </span>
                {discountPct !== null && (
                  <span className="inline-flex items-center px-md py-xs rounded-pill bg-accent-tint text-accent-dark font-label text-label-md">
                    Save {discountPct}%
                  </span>
                )}
              </div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-ink text-balance">
                {service.name}
              </h1>
              <p className="font-body text-body-lg text-muted text-pretty">
                {service.shortDescription}
              </p>
            </div>

            {/* Key Attributes Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
              <div className="rounded-md border border-border bg-surface p-lg flex items-center gap-md">
                <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                  water_drop
                </span>
                <div>
                  <p className="font-label text-label-md text-muted">Sample type</p>
                  <p className="font-body text-body-md font-semibold text-ink">
                    {service.sampleType ?? 'Blood'}
                  </p>
                </div>
              </div>
              <div className="rounded-md border border-border bg-surface p-lg flex items-center gap-md">
                <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                  schedule
                </span>
                <div>
                  <p className="font-label text-label-md text-muted">Report time</p>
                  <p className="font-body text-body-md font-semibold text-ink">
                    {service.turnaroundText ?? 'Same day'}
                  </p>
                </div>
              </div>
              <div className="rounded-md border border-border bg-surface p-lg flex items-center gap-md">
                <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                  restaurant
                </span>
                <div>
                  <p className="font-label text-label-md text-muted">Fasting</p>
                  <p className="font-body text-body-md font-semibold text-ink">
                    {(service.preparation ?? '').toLowerCase().includes('fast for')
                      ? 'Fasting required'
                      : 'Not required'}
                  </p>
                </div>
              </div>
            </div>

            {/* Preparation Box (Mist background per Style Guide §10) */}
            <section className="rounded-md bg-primary-tint border border-border p-lg flex items-start gap-md">
              <div className="w-[44px] h-[44px] rounded-pill bg-background text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  info
                </span>
              </div>
              <div className="flex flex-col gap-xs">
                <h2 className="font-title text-title-md text-ink">How to prepare for this test</h2>
                <p className="font-body text-body-md text-ink">
                  {service.preparation ??
                    'No special preparation is required. Continue your regular medications unless advised otherwise by your doctor.'}
                </p>
              </div>
            </section>

            {/* Description & Clinical Overview */}
            {service.description && (
              <section className="flex flex-col gap-md">
                <h2 className="font-headline text-headline-sm-mobile md:text-headline-sm text-ink">
                  What this test checks
                </h2>
                <p className="font-body text-body-md text-muted max-w-prose">
                  {service.description}
                </p>
              </section>
            )}
          </div>

          {/* Right Sticky Booking Card */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-md border border-border bg-background p-xl shadow-[0_8px_24px_rgba(15,42,61,0.12)] flex flex-col gap-lg">
              <div className="rounded-sm overflow-hidden border border-border bg-primary-tint">
                <img
                  src={service.imageUrl ?? '/images/test-vials.svg'}
                  alt={service.name}
                  className="w-full h-[200px] object-cover"
                />
              </div>

              <div className="flex items-baseline justify-between gap-md">
                <div>
                  <p className="font-label text-label-md text-muted">Lahore home-visit price</p>
                  <div className="flex items-baseline gap-sm mt-xs">
                    <span className="font-price text-headline-md text-ink tabular-nums">
                      {formatPkr(service.price)}
                    </span>
                    {service.compareAtPrice && service.compareAtPrice > service.price && (
                      <span className="font-body text-body-md text-muted line-through tabular-nums">
                        {formatPkr(service.compareAtPrice)}
                      </span>
                    )}
                  </div>
                </div>
                {savings > 0 && (
                  <span className="inline-flex items-center px-md py-xs rounded-pill bg-accent-tint text-accent-dark font-label text-label-md">
                    Save {formatPkr(savings)}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-sm text-body-sm text-ink border-y border-border py-md">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
                    check_circle
                  </span>
                  <span>Free home collection across Lahore (Rs. 0)</span>
                </div>
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
                    check_circle
                  </span>
                  <span>Pay cash or mobile wallet at collection</span>
                </div>
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
                    check_circle
                  </span>
                  <span>Verified PDF sent on WhatsApp &amp; email</span>
                </div>
              </div>

              <div className="flex flex-col gap-sm">
                <AddToBookingDetailButton
                  item={{
                    type: 'service',
                    id: service.id,
                    slug: service.slug,
                    name: service.name,
                    price: service.price,
                    compareAtPrice: service.compareAtPrice,
                    subtitle: service.sampleType ?? 'Lab test',
                  }}
                />
                <a
                  href={whatsappHref}
                  className="w-full inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-md rounded-pill border-[1.5px] border-primary bg-background text-primary font-body font-semibold text-body-md hover:bg-primary-tint"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    call
                  </span>
                  <span>Book by phone: {whatsappDisplay}</span>
                </a>
              </div>
            </div>
          </aside>
        </div>

        {/* Related Tests */}
        {related.length > 0 && (
          <section className="pt-xl border-t border-border">
            <h2 className="font-headline text-headline-sm-mobile md:text-headline-sm text-ink mb-lg">
              Often booked together
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
              {related.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/tests/${rel.slug}`}
                  className="bg-surface rounded-md border border-border p-lg flex items-center justify-between gap-md hover:border-primary transition-colors"
                >
                  <div>
                    <h3 className="font-title text-title-md text-ink">{rel.name}</h3>
                    <p className="font-body text-body-sm text-muted">
                      {rel.turnaroundText ?? 'Same day'}
                    </p>
                  </div>
                  <span className="font-price text-body-md font-bold text-primary tabular-nums shrink-0">
                    {formatPkr(rel.price)}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
