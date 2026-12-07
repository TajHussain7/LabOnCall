import React from 'react';
import Link from 'next/link';
import { fetchHomeBundle } from '@/lib/api';
import { ServiceCard } from '@/components/public/ServiceCard';
import { PackageCard } from '@/components/public/PackageCard';
import { FaqAccordion } from '@/components/public/FaqAccordion';

export const revalidate = 60;

export default async function HomePage() {
  const bundle = await fetchHomeBundle();
  const banner = bundle.banners[0];
  const business = bundle.settings.business;
  const phoneDisplay = business?.phoneDisplay ?? '042 111 522 662';
  const phoneHref = `tel:${business?.phone ?? '+9242111522662'}`;
  const whatsappDisplay = business?.whatsappDisplay ?? '+92 300 1234567';
  const whatsappHref = `tel:${business?.whatsapp ?? '+923001234567'}`;

  return (
    <>
      {/* Hero Section (PUB-010) */}
      <section className="bg-primary-tint py-3xl md:py-4xl border-b border-border">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl grid grid-cols-1 lg:grid-cols-12 gap-2xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-lg">
            <span className="inline-flex items-center gap-xs self-start px-md py-xs rounded-pill bg-background border border-border font-label text-label-md text-primary">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                location_on
              </span>
              <span>Serving Lahore · {business?.hours ?? '7:00 AM – 10:00 PM'}</span>
            </span>

            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-ink text-balance">
              {banner?.title ?? 'Lab tests at your doorstep in Lahore.'}
            </h1>

            <p className="font-body text-body-lg text-muted max-w-prose text-pretty">
              {banner?.subtitle ??
                'Book blood tests and health packages in under three minutes—no account required. Our trained collector visits your home and sends verified reports to your phone.'}
            </p>

            <div className="flex flex-wrap items-center gap-md pt-xs">
              <Link
                href={banner?.buttonUrl ?? '/tests'}
                className="inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-md rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-accent-dark active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 focus-visible:ring-offset-2"
              >
                <span>{banner?.buttonLabel ?? 'Book a home visit'}</span>
              </Link>

              <a
                href={whatsappHref}
                className="inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-md rounded-pill border-[1.5px] border-primary bg-background text-primary font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-primary-tint active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 focus-visible:ring-offset-2"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  call
                </span>
                <span>Call {whatsappDisplay}</span>
              </a>
            </div>

            {/* 3 Trust Ticks */}
            <ul className="flex flex-wrap items-center gap-x-xl gap-y-sm pt-sm text-body-sm text-ink">
              <li className="flex items-center gap-xs">
                <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
                  check_circle
                </span>
                <span>Free home collection</span>
              </li>
              <li className="flex items-center gap-xs">
                <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
                  check_circle
                </span>
                <span>Pay at your door</span>
              </li>
              <li className="flex items-center gap-xs">
                <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
                  check_circle
                </span>
                <span>Reports via WhatsApp</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-lg overflow-hidden border border-border shadow-[0_8px_24px_rgba(15,42,61,0.12)] bg-background">
              <img
                src={banner?.desktopImageUrl ?? '/images/hero-collection.svg'}
                alt="Lab on Call phlebotomist arriving at a Lahore home with a sealed sample collection kit"
                className="w-full h-[320px] md:h-[400px] object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Category Tiles (PUB-011) */}
      <section id="categories" className="py-3xl md:py-4xl bg-background">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xl">
            <div>
              <h2 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
                Browse by category
              </h2>
              <p className="font-body text-body-md text-muted mt-xs">
                Find the test or health bundle you need in seconds.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-lg items-stretch">
            {bundle.categories.slice(0, 4).map((cat) => (
              <Link
                key={cat.id}
                href={cat.slug === 'packages' ? '/packages' : `/tests?category=${cat.slug}`}
                className="h-full bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06),0_4px_12px_rgba(15,42,61,0.06)] flex flex-col gap-sm transition-transform duration-default ease-default hover:-translate-y-[2px] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 focus-visible:ring-offset-2"
              >
                <div className="w-[44px] h-[44px] rounded-sm bg-primary-tint text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    {cat.icon ?? 'science'}
                  </span>
                </div>
                <h3 className="font-title text-title-md text-ink">{cat.name}</h3>
                <p className="font-body text-body-sm text-muted">{cat.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Services (PUB-012) */}
      <section id="featured-tests" className="py-3xl md:py-4xl bg-surface border-y border-border">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-md mb-xl">
            <div>
              <h2 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
                Popular lab tests
              </h2>
              <p className="font-body text-body-md text-muted mt-xs">
                Transparent PKR pricing—no extra home-visit fee anywhere in Lahore.
              </p>
            </div>
            <Link
              href="/tests"
              className="inline-flex items-center gap-xs font-body text-body-md font-semibold text-primary hover:text-primary-dark shrink-0"
            >
              <span>View all tests</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-xl items-stretch">
            {bundle.featuredServices.slice(0, 3).map((service) => (
              <ServiceCard key={service.id} service={service} showImage />
            ))}
          </div>
        </div>
      </section>

      {/* Health Packages (PUB-013) */}
      <section id="packages" className="py-3xl md:py-4xl bg-background">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-md mb-xl">
            <div>
              <h2 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
                Health checkup packages
              </h2>
              <p className="font-body text-body-md text-muted mt-xs">
                Combined test bundles for families and parents in Lahore, priced lower than individual tests.
              </p>
            </div>
            <Link
              href="/packages"
              className="inline-flex items-center gap-xs font-body text-body-md font-semibold text-primary hover:text-primary-dark shrink-0"
            >
              <span>All packages</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-xl items-stretch">
            {bundle.packages.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </div>
        </div>
      </section>

      {/* How It Works (PUB-014) */}
      <section id="how-it-works" className="py-3xl md:py-4xl bg-surface border-y border-border">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl">
          <div className="max-w-prose mb-2xl">
            <h2 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
              How home collection works
            </h2>
            <p className="font-body text-body-md text-muted mt-xs">
              Four simple steps from booking to verified report—without stepping into traffic.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-xl">
            {bundle.howItWorks.map((step, index) => (
              <div key={step.id} className="flex flex-col gap-sm">
                <div className="w-[48px] h-[48px] rounded-pill bg-primary text-on-primary flex items-center justify-center font-headline text-title-md">
                  {index + 1}
                </div>
                <h3 className="font-title text-title-md text-ink">{step.title}</h3>
                <p className="font-body text-body-sm text-muted text-pretty">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust Points (PUB-015) */}
      <section className="py-3xl md:py-4xl bg-background">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-xl">
            {bundle.trustPoints.map((point) => (
              <article
                key={point.id}
                className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06),0_4px_12px_rgba(15,42,61,0.06)] flex flex-col gap-md"
              >
                <div className="w-[48px] h-[48px] rounded-pill bg-primary-tint text-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    {point.icon ?? 'verified'}
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-md text-ink">{point.title}</h3>
                  <p className="font-body text-body-sm text-muted mt-xs">{point.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials (PUB-016) */}
      <section className="py-3xl md:py-4xl bg-surface border-y border-border">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl">
          <div className="mb-xl">
            <h2 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
              Trusted by families across Lahore
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-xl items-stretch">
            {bundle.testimonials.map((t) => (
              <blockquote
                key={t.id}
                className="h-full bg-primary-tint rounded-md border border-border p-lg flex flex-col justify-between gap-md"
              >
                <div className="flex flex-col gap-sm">
                  <div className="flex items-center gap-xs text-warning" aria-label={`${t.rating ?? 5} out of 5 stars`}>
                    {Array.from({ length: t.rating ?? 5 }).map((_, i) => (
                      <span
                        key={i}
                        className="material-symbols-outlined text-[18px]"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        star
                      </span>
                    ))}
                  </div>
                  <p className="font-body text-body-md text-ink text-pretty">&ldquo;{t.body}&rdquo;</p>
                </div>
                <footer className="font-body text-body-sm">
                  <strong className="font-semibold text-ink block">{t.authorName}</strong>
                  {t.areaLabel && <span className="text-muted">{t.areaLabel}</span>}
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section (PUB-017) */}
      <section id="faq" className="py-3xl md:py-4xl bg-background">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl grid grid-cols-1 lg:grid-cols-12 gap-2xl">
          <div className="lg:col-span-4">
            <h2 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
              Common questions
            </h2>
            <p className="font-body text-body-md text-muted mt-sm">
              Everything you need to know before booking a home collection in Lahore.
            </p>
          </div>

          <div className="lg:col-span-8">
            <FaqAccordion faqs={bundle.faqs} />
          </div>
        </div>
      </section>

      {/* Call-to-Action Band (PUB-018) */}
      <section className="py-3xl bg-primary-tint border-t border-border">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-xl">
          <div>
            <h2 className="font-headline text-headline-md-mobile md:text-headline-md text-ink">
              Ready to book your home test?
            </h2>
            <p className="font-body text-body-md text-muted mt-xs">
              Pick a slot today—our Lahore support team will call within 15 minutes to confirm.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-md shrink-0">
            <Link
              href="/tests"
              className="inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-md rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-accent-dark"
            >
              <span>Book a test now</span>
            </Link>
            <a
              href={phoneHref}
              className="inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-md rounded-pill bg-primary text-on-primary font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-primary-dark"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                call
              </span>
              <span className="tabular-nums">{phoneDisplay}</span>
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
