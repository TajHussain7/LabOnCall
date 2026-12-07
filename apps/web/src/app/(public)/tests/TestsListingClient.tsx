'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { PublicCategory, PublicPackage, PublicService } from '@/lib/types';
import { ServiceCard } from '@/components/public/ServiceCard';
import { PackageCard } from '@/components/public/PackageCard';

export function TestsListingClient({
  initialServices,
  initialPackages,
  categories,
  initialCategory = 'all',
  initialQuery = '',
}: {
  initialServices: PublicService[];
  initialPackages: PublicPackage[];
  categories: PublicCategory[];
  initialCategory?: string;
  initialQuery?: string;
}) {
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState<'popular' | 'price-asc' | 'price-desc' | 'name-asc'>('popular');

  const filteredServices = useMemo(() => {
    if (activeCategory === 'packages') return [];
    const q = query.trim().toLowerCase();
    const list = initialServices.filter((svc) => {
      const catMatch = activeCategory === 'all' || svc.category?.slug === activeCategory;
      const textMatch =
        !q ||
        svc.name.toLowerCase().includes(q) ||
        (svc.shortDescription ?? '').toLowerCase().includes(q) ||
        svc.keywords.some((k) => k.toLowerCase().includes(q));
      return catMatch && textMatch;
    });

    if (sort === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sort === 'name-asc') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [initialServices, activeCategory, query, sort]);

  const filteredPackages = useMemo(() => {
    if (activeCategory !== 'all' && activeCategory !== 'packages') return [];
    const q = query.trim().toLowerCase();
    return initialPackages.filter(
      (pkg) => !q || pkg.name.toLowerCase().includes(q) || (pkg.shortDescription ?? '').toLowerCase().includes(q),
    );
  }, [initialPackages, activeCategory, query]);

  const totalShown = filteredServices.length + filteredPackages.length;

  return (
    <div className="bg-surface py-2xl md:py-3xl min-h-[70vh]">
      <div className="max-w-[1200px] mx-auto px-lg md:px-xl flex flex-col gap-xl">
        {/* Page Header & Breadcrumb */}
        <div className="flex flex-col gap-sm">
          <nav aria-label="Breadcrumb" className="font-body text-body-sm text-muted flex items-center gap-xs">
            <Link href="/" className="hover:text-primary">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-ink font-medium">Lab Tests &amp; Packages</span>
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-md">
            <div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-ink">
                Diagnostic Tests &amp; Packages
              </h1>
              <p className="font-body text-body-md text-muted mt-xs">
                Free home sample collection across Lahore · All prices in PKR.
              </p>
            </div>
            <span className="font-body text-body-sm text-muted tabular-nums">
              Showing {totalShown} items
            </span>
          </div>
        </div>

        {/* Filter & Sort Bar (PUB-020) */}
        <div className="bg-background rounded-md border border-border p-lg shadow-[0_1px_2px_rgba(15,42,61,0.06)] flex flex-col gap-lg">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-lg">
            <div className="flex flex-wrap items-center gap-sm" role="group" aria-label="Filter by category">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`min-h-[40px] px-lg py-xs rounded-pill font-label text-label-md transition-colors duration-fast ${
                  activeCategory === 'all'
                    ? 'bg-primary text-on-primary'
                    : 'bg-primary-tint text-primary hover:bg-primary hover:text-on-primary'
                }`}
              >
                All Services
              </button>
              {categories
                .filter((c) => c.slug !== 'packages')
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.slug)}
                    className={`min-h-[40px] px-lg py-xs rounded-pill font-label text-label-md transition-colors duration-fast ${
                      activeCategory === cat.slug
                        ? 'bg-primary text-on-primary'
                        : 'bg-primary-tint text-primary hover:bg-primary hover:text-on-primary'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => setActiveCategory('packages')}
                className={`min-h-[40px] px-lg py-xs rounded-pill font-label text-label-md transition-colors duration-fast ${
                  activeCategory === 'packages'
                    ? 'bg-primary text-on-primary'
                    : 'bg-primary-tint text-primary hover:bg-primary hover:text-on-primary'
                }`}
              >
                Health Packages
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-md shrink-0">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by name or keyword..."
                className="h-[44px] w-full sm:w-[220px] rounded-sm border border-border bg-surface px-md text-body-sm text-ink placeholder:text-muted focus:bg-background focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
              />
              <label className="flex items-center gap-sm">
                <span className="font-label text-label-md text-muted">Sort:</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="h-[44px] rounded-sm border border-border bg-background px-md pr-2xl font-body text-body-sm text-ink focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
                >
                  <option value="popular">Most Popular</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="name-asc">Name: A to Z</option>
                </select>
              </label>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {totalShown === 0 ? (
          <div className="bg-background rounded-md border border-border p-3xl text-center flex flex-col items-center gap-md">
            <span className="material-symbols-outlined text-[40px] text-primary" aria-hidden="true">
              search_off
            </span>
            <p className="font-body text-body-lg text-ink">
              No tests found — try another word or browse all tests.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setQuery('');
              }}
              className="min-h-[44px] px-xl rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold hover:bg-primary-dark"
            >
              Show all tests
            </button>
          </div>
        ) : (
          <>
            {filteredServices.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-xl items-stretch">
                {filteredServices.map((svc) => (
                  <ServiceCard key={svc.id} service={svc} />
                ))}
              </div>
            )}

            {filteredPackages.length > 0 && (
              <section className="flex flex-col gap-md pt-md">
                <h2 className="font-headline text-headline-sm-mobile md:text-headline-sm text-ink">
                  Health Packages
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-xl items-stretch">
                  {filteredPackages.map((pkg) => (
                    <PackageCard key={pkg.id} pkg={pkg} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
