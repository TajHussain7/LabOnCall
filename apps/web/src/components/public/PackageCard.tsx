'use client';

import React from 'react';
import Link from 'next/link';
import { formatPkr } from '@laboncall/shared';
import { useBasket } from '@/lib/basket';
import type { PublicPackage } from '@/lib/types';

export function PackageCard({ pkg }: { pkg: PublicPackage }) {
  const { hasItem, toggleItem } = useBasket();
  const added = hasItem('package', pkg.id);

  return (
    <article className="h-full bg-background rounded-md border border-border overflow-hidden shadow-[0_1px_2px_rgba(15,42,61,0.06),0_4px_12px_rgba(15,42,61,0.06)] flex flex-col justify-between">
      <div>
        <div className="bg-primary-tint px-lg py-md border-b border-border flex items-center justify-between gap-sm">
          <span className="font-label text-label-md uppercase text-primary">
            Includes {pkg.items.length} tests
          </span>
          {pkg.savings > 0 && (
            <span className="inline-flex items-center gap-xs font-label text-label-md text-success">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                savings
              </span>
              <span className="tabular-nums">You save {formatPkr(pkg.savings)}</span>
            </span>
          )}
        </div>

        <div className="p-lg flex flex-col gap-md">
          <div className="flex items-start gap-md">
            {pkg.imageUrl && (
              <img
                src={pkg.imageUrl}
                alt={pkg.name}
                className="w-[88px] h-16 rounded-sm object-cover shrink-0 border border-border"
              />
            )}
            <div>
              <Link href={`/packages/${pkg.slug}`} className="group">
                <h3 className="font-headline text-headline-sm-mobile md:text-headline-sm text-ink group-hover:text-primary transition-colors">
                  {pkg.name}
                </h3>
              </Link>
              <p className="font-body text-body-md text-muted mt-xs">{pkg.shortDescription}</p>
            </div>
          </div>

          <details className="rounded-sm border border-border bg-surface px-md py-sm">
            <summary className="cursor-pointer font-body text-body-sm font-semibold text-primary flex items-center justify-between">
              <span>See all {pkg.items.length} included tests</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                expand_more
              </span>
            </summary>
            <ul className="mt-sm pt-sm border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-xs font-body text-body-sm text-ink">
              {pkg.items.map((item) => (
                <li key={item.serviceId}>• {item.service.name}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>

      <footer className="px-lg pb-lg pt-md border-t border-border flex flex-wrap items-center justify-between gap-md">
        <div className="flex items-baseline gap-sm">
          <span className="font-price text-price text-ink tabular-nums">{formatPkr(pkg.price)}</span>
          {pkg.sumOfParts > pkg.price && (
            <span className="font-body text-body-sm text-muted line-through tabular-nums">
              {formatPkr(pkg.sumOfParts)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            toggleItem({
              type: 'package',
              id: pkg.id,
              slug: pkg.slug,
              name: pkg.name,
              price: pkg.price,
              compareAtPrice: pkg.sumOfParts,
              subtitle: `Package · ${pkg.items.length} tests`,
            })
          }
          className={
            added
              ? 'inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-sm rounded-pill border-[1.5px] border-primary bg-primary-tint text-primary font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-background'
              : 'inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-sm rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-accent-dark active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 focus-visible:ring-offset-2'
          }
        >
          <span>{added ? '✓ Added · Remove' : 'Add to booking'}</span>
        </button>
      </footer>
    </article>
  );
}
