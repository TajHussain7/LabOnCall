'use client';

import React from 'react';
import Link from 'next/link';
import { formatPkr } from '@laboncall/shared';
import { useBasket } from '@/lib/basket';
import type { PublicService } from '@/lib/types';

export function ServiceCard({
  service,
  showImage = false,
}: {
  service: PublicService;
  showImage?: boolean;
}) {
  const { hasItem, toggleItem } = useBasket();
  const added = hasItem('service', service.id);

  const discountPct =
    service.compareAtPrice && service.compareAtPrice > service.price
      ? Math.round(((service.compareAtPrice - service.price) / service.compareAtPrice) * 100)
      : null;

  return (
    <article className="h-full bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06),0_4px_12px_rgba(15,42,61,0.06)] flex flex-col justify-between gap-md transition-transform duration-default ease-default hover:-translate-y-[2px]">
      <div className="flex flex-col gap-sm">
        {showImage && (
          <Link href={`/tests/${service.slug}`} className="rounded-sm overflow-hidden bg-primary-tint mb-xs block">
            <img
              src={service.imageUrl ?? '/images/test-vials.svg'}
              alt={service.name}
              className="w-full h-[160px] object-cover"
            />
          </Link>
        )}

        <div className="flex items-center justify-between gap-sm">
          <span className="inline-flex items-center px-md py-xs rounded-pill bg-primary-tint text-primary font-label text-label-md">
            {service.category?.name ?? 'Lab Test'}
          </span>
          {discountPct !== null && (
            <span className="inline-flex items-center px-md py-xs rounded-pill bg-accent-tint text-accent-dark font-label text-label-md">
              Save {discountPct}%
            </span>
          )}
        </div>

        <Link href={`/tests/${service.slug}`} className="group">
          <h3 className="font-title text-title-md text-ink group-hover:text-primary transition-colors">
            {service.name}
          </h3>
        </Link>

        <p className="font-body text-body-sm text-muted line-clamp-2">
          {service.shortDescription ??
            `${service.sampleType ?? 'Blood sample'} · ${service.turnaroundText ?? 'Same day'}`}
        </p>
      </div>

      <footer className="flex flex-col gap-md pt-sm border-t border-border">
        <div className="flex items-baseline justify-between gap-sm">
          <div className="flex items-baseline gap-sm">
            <span className="font-price text-price text-ink tabular-nums">
              {formatPkr(service.price)}
            </span>
            {service.compareAtPrice && service.compareAtPrice > service.price && (
              <span className="font-body text-body-sm text-muted line-through tabular-nums">
                {formatPkr(service.compareAtPrice)}
              </span>
            )}
          </div>
          <Link
            href={`/tests/${service.slug}`}
            className="font-body text-body-sm font-semibold text-primary hover:underline"
          >
            Details
          </Link>
        </div>

        <button
          type="button"
          onClick={() =>
            toggleItem({
              type: 'service',
              id: service.id,
              slug: service.slug,
              name: service.name,
              price: service.price,
              compareAtPrice: service.compareAtPrice,
              subtitle: service.sampleType ?? 'Lab test',
            })
          }
          className={
            added
              ? 'w-full inline-flex items-center justify-center gap-sm min-h-[48px] px-lg py-sm rounded-pill border-[1.5px] border-primary bg-primary-tint text-primary font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-background focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 focus-visible:ring-offset-2'
              : 'w-full inline-flex items-center justify-center gap-sm min-h-[48px] px-lg py-sm rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md transition-colors duration-fast ease-fast hover:bg-accent-dark active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 focus-visible:ring-offset-2'
          }
        >
          <span>{added ? '✓ Added · Remove' : 'Add to booking'}</span>
        </button>
      </footer>
    </article>
  );
}
