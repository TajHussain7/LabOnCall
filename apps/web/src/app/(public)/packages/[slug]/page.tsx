import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatPkr } from '@laboncall/shared';
import { fetchPublicPackages } from '@/lib/api';
import { AddToBookingDetailButton } from '@/app/(public)/tests/[slug]/AddToBookingDetailButton';

export const revalidate = 60;

export default async function PackageDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const packages = await fetchPublicPackages();
  const pkg = packages.find((p) => p.slug === slug);
  if (!pkg) notFound();

  return (
    <div className="py-2xl md:py-3xl bg-background">
      <div className="max-w-[1200px] mx-auto px-lg md:px-xl flex flex-col gap-2xl">
        <nav aria-label="Breadcrumb" className="font-body text-body-sm text-muted flex items-center gap-xs">
          <Link href="/" className="hover:text-primary">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/packages" className="hover:text-primary">
            Packages
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-ink font-medium">{pkg.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2xl items-start">
          <div className="lg:col-span-7 flex flex-col gap-xl">
            <div className="flex flex-col gap-sm">
              <div className="flex items-center gap-sm">
                <span className="inline-flex items-center px-md py-xs rounded-pill bg-primary-tint text-primary font-label text-label-md">
                  Includes {pkg.items.length} tests
                </span>
                {pkg.savings > 0 && (
                  <span className="inline-flex items-center px-md py-xs rounded-pill bg-accent-tint text-accent-dark font-label text-label-md">
                    You save {formatPkr(pkg.savings)}
                  </span>
                )}
              </div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-ink">
                {pkg.name}
              </h1>
              <p className="font-body text-body-lg text-muted">{pkg.shortDescription}</p>
            </div>

            <section className="rounded-md border border-border bg-surface p-xl flex flex-col gap-md">
              <h2 className="font-headline text-headline-sm-mobile text-ink">
                Tests included in this package ({pkg.items.length})
              </h2>
              <ul className="divide-y divide-border">
                {pkg.items.map((item) => (
                  <li key={item.serviceId} className="py-md flex items-center justify-between gap-md">
                    <Link
                      href={`/tests/${item.service.slug}`}
                      className="font-body text-body-md font-semibold text-ink hover:text-primary"
                    >
                      {item.service.name}
                    </Link>
                    <span className="font-body text-body-sm text-muted tabular-nums">
                      Individual: {formatPkr(item.service.price)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-md border border-border bg-background p-xl shadow-[0_8px_24px_rgba(15,42,61,0.12)] flex flex-col gap-lg">
              <div>
                <p className="font-label text-label-md text-muted">Package bundle price</p>
                <div className="flex items-baseline gap-sm mt-xs">
                  <span className="font-price text-headline-md text-ink tabular-nums">
                    {formatPkr(pkg.price)}
                  </span>
                  {pkg.sumOfParts > pkg.price && (
                    <span className="font-body text-body-md text-muted line-through tabular-nums">
                      {formatPkr(pkg.sumOfParts)}
                    </span>
                  )}
                </div>
              </div>

              <AddToBookingDetailButton
                item={{
                  type: 'package',
                  id: pkg.id,
                  slug: pkg.slug,
                  name: pkg.name,
                  price: pkg.price,
                  compareAtPrice: pkg.sumOfParts,
                  subtitle: `Package · ${pkg.items.length} tests`,
                }}
              />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
