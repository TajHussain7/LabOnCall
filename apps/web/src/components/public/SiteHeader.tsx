'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { formatPkr } from '@laboncall/shared';
import { useBasket } from '@/lib/basket';
import { apiFetch } from '@/lib/api';
import type { PublicSettings } from '@/lib/types';

interface SuggestItem {
  type: 'service' | 'package';
  id: string;
  name: string;
  slug: string;
  price: number;
}

export function SiteHeader({ settings }: { settings?: PublicSettings }) {
  const pathname = usePathname();
  const router = useRouter();
  const { items, subtotal, drawerOpen, setDrawerOpen, removeItem } = useBasket();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SuggestItem[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const announcement = settings?.announcement;
  const business = settings?.business;
  const phoneDisplay = business?.phoneDisplay ?? '042 111 522 662';
  const phoneHref = `tel:${business?.phone ?? '+9242111522662'}`;

  useEffect(() => {
    const trimmed = query.trim();
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<SuggestItem[]>(
          `/api/public/search/suggest?q=${encodeURIComponent(trimmed)}`,
        );
        if (res.ok && res.data) {
          setSuggestions(res.data);
          return;
        }
      } catch {
        // Fallback suggestions when offline
      }
      setSuggestions([
        { type: 'service', id: '1', name: 'HbA1c (Sugar Average Test)', slug: 'hba1c-sugar-average-test', price: 1450 },
        { type: 'service', id: '2', name: 'CBC (Complete Blood Count)', slug: 'cbc-complete-blood-count', price: 850 },
      ]);
    }, 180);

    return () => clearTimeout(timer);
  }, [query]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowSuggest(false);
    router.push(`/tests${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
  }

  return (
    <>
      {/* Announcement Bar (PUB-001) */}
      {announcement?.is_active !== false && (
        <div className="bg-ink text-on-ink py-sm px-lg">
          <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-center gap-sm text-center">
            <span className="font-body text-body-sm">
              {announcement?.text ??
                'Free home sample collection across Lahore · Same-day reports for routine blood tests'}
            </span>
            <Link
              href={announcement?.url ?? '/tests'}
              className="font-label text-label-md underline underline-offset-4 hover:text-primary-tint focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 rounded-sm px-xs"
            >
              {announcement?.ctaLabel ?? 'Browse tests'}
            </Link>
          </div>
        </div>
      )}

      {/* Sticky Global Header (PUB-002, PUB-003) */}
      <header className="sticky top-0 z-40 bg-background border-b border-border shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
        <div className="max-w-[1200px] mx-auto px-lg md:px-xl h-[60px] md:h-[72px] flex items-center justify-between gap-lg">
          <div className="flex items-center gap-sm shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="lg:hidden w-[44px] h-[44px] -ml-sm rounded-sm flex items-center justify-center text-ink hover:bg-surface"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                {mobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>

            <Link
              href="/"
              className="flex items-center gap-sm shrink-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35 rounded-sm"
            >
              <div className="w-[36px] h-[36px] rounded-sm bg-primary text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  biotech
                </span>
              </div>
              <span className="font-headline text-headline-sm-mobile md:text-headline-sm text-ink tracking-tight">
                {business?.name ?? 'Lab on Call'}
              </span>
            </Link>
          </div>

          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-xl">
            <Link
              href="/tests"
              className={`font-body text-body-sm transition-colors duration-fast ${
                pathname?.startsWith('/tests')
                  ? 'font-semibold text-primary border-b-2 border-primary py-xs'
                  : 'font-medium text-ink hover:text-primary'
              }`}
            >
              Lab Tests
            </Link>
            <Link
              href="/packages"
              className={`font-body text-body-sm transition-colors duration-fast ${
                pathname?.startsWith('/packages')
                  ? 'font-semibold text-primary border-b-2 border-primary py-xs'
                  : 'font-medium text-ink hover:text-primary'
              }`}
            >
              Packages
            </Link>
            <Link
              href="/#how-it-works"
              className="font-body text-body-sm font-medium text-ink hover:text-primary transition-colors duration-fast"
            >
              How It Works
            </Link>
            <Link
              href="/track"
              className={`font-body text-body-sm transition-colors duration-fast ${
                pathname?.startsWith('/track')
                  ? 'font-semibold text-primary border-b-2 border-primary py-xs'
                  : 'font-medium text-ink hover:text-primary'
              }`}
            >
              Track Booking
            </Link>
          </nav>

          {/* Header Search (PUB-021) */}
          <form onSubmit={handleSearchSubmit} className="hidden md:block flex-1 max-w-[340px] relative">
            <label className="relative flex items-center">
              <span className="sr-only font-label text-label-md">Search lab tests</span>
              <span
                className="material-symbols-outlined text-[20px] text-muted absolute left-lg pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 180)}
                placeholder="Search tests (e.g. CBC, sugar, thyroid)..."
                className="h-[44px] w-full rounded-pill border border-border bg-surface pl-[44px] pr-lg text-body-sm text-ink placeholder:text-muted focus:bg-background focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
              />
            </label>

            {showSuggest && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-12 bg-background border border-border rounded-md shadow-[0_8px_24px_rgba(15,42,61,0.12)] p-sm z-50">
                <p className="font-label text-label-md text-muted px-md py-xs">
                  {query.trim() ? 'Matching tests' : 'Popular matches'}
                </p>
                {suggestions.map((item) => (
                  <Link
                    key={`${item.type}-${item.id}`}
                    href={item.type === 'package' ? `/packages/${item.slug}` : `/tests/${item.slug}`}
                    className="flex items-center justify-between px-md py-sm rounded-sm hover:bg-surface text-body-sm text-ink"
                  >
                    <span>{item.name}</span>
                    <span className="font-semibold tabular-nums text-primary">{formatPkr(item.price)}</span>
                  </Link>
                ))}
              </div>
            )}
          </form>

          {/* Call & Booking Basket */}
          <div className="flex items-center gap-md shrink-0">
            <a
              href={phoneHref}
              className="hidden sm:inline-flex items-center gap-xs font-body text-body-sm font-semibold text-primary hover:text-primary-dark px-sm py-sm rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                call
              </span>
              <span className="tabular-nums">{phoneDisplay}</span>
            </a>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open booking basket"
              className="relative inline-flex items-center justify-center gap-xs h-[44px] px-lg rounded-pill border border-border bg-background text-ink font-body text-body-sm font-semibold transition-colors duration-fast hover:bg-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35"
            >
              <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
                shopping_bag
              </span>
              <span className="hidden sm:inline">Basket</span>
              <span className="inline-flex items-center justify-center min-w-6 h-6 px-xs rounded-pill bg-accent text-on-accent font-label text-label-md tabular-nums">
                {items.length}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-border bg-background px-lg py-md flex flex-col gap-sm">
            <form onSubmit={handleSearchSubmit} className="relative">
              <span
                className="material-symbols-outlined text-[20px] text-muted absolute left-lg top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tests (e.g. CBC, sugar)..."
                className="h-[44px] w-full rounded-pill border border-border bg-surface pl-[44px] pr-lg text-body-md text-ink"
              />
            </form>
            <Link href="/tests" onClick={() => setMobileMenuOpen(false)} className="py-sm font-body text-body-md font-medium text-ink">
              Lab Tests
            </Link>
            <Link href="/packages" onClick={() => setMobileMenuOpen(false)} className="py-sm font-body text-body-md font-medium text-ink">
              Health Packages
            </Link>
            <Link href="/#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-sm font-body text-body-md font-medium text-ink">
              How It Works
            </Link>
            <Link href="/track" onClick={() => setMobileMenuOpen(false)} className="py-sm font-body text-body-md font-medium text-ink">
              Track Booking
            </Link>
            <Link href="/about" onClick={() => setMobileMenuOpen(false)} className="py-sm font-body text-body-md font-medium text-ink">
              About Us
            </Link>
            <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="py-sm font-body text-body-md font-medium text-ink">
              Contact
            </Link>
          </div>
        )}
      </header>

      {/* Slide-over Booking Basket Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="basket-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="bg-background w-full max-w-[400px] min-h-screen p-xl flex flex-col justify-between shadow-[0_8px_24px_rgba(15,42,61,0.18)]">
            <div className="overflow-y-auto">
              <div className="flex items-center justify-between pb-md border-b border-border">
                <h2 id="basket-drawer-title" className="font-headline text-headline-sm-mobile text-ink">
                  Your booking basket
                </h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close basket"
                  className="w-[44px] h-[44px] rounded-pill border border-border flex items-center justify-center text-ink hover:bg-surface"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              {items.length === 0 ? (
                <div className="py-3xl text-center flex flex-col items-center gap-md">
                  <span className="material-symbols-outlined text-[40px] text-primary" aria-hidden="true">
                    shopping_bag
                  </span>
                  <p className="font-body text-body-md text-muted">
                    Your basket is empty. Add blood tests or packages to book a Lahore home visit.
                  </p>
                  <Link
                    href="/tests"
                    onClick={() => setDrawerOpen(false)}
                    className="inline-flex items-center justify-center min-h-[44px] px-xl rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold hover:bg-primary-dark"
                  >
                    Browse lab tests
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-border mt-md">
                  {items.map((item) => (
                    <li key={`${item.type}-${item.id}`} className="py-md flex items-center justify-between gap-md">
                      <div className="min-w-0">
                        <p className="font-body text-body-md font-semibold text-ink truncate">{item.name}</p>
                        <p className="font-body text-body-sm text-muted">
                          {item.subtitle ?? (item.type === 'package' ? 'Health package' : 'Lab test')}
                        </p>
                      </div>
                      <div className="flex items-center gap-sm shrink-0">
                        <span className="font-price text-body-md font-bold text-ink tabular-nums">
                          {formatPkr(item.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.type, item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="w-8 h-8 rounded-pill text-muted hover:text-danger hover:bg-accent-tint flex items-center justify-center"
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
            </div>

            {items.length > 0 && (
              <div className="pt-lg border-t border-border flex flex-col gap-md">
                <div className="flex items-center justify-between font-body text-body-sm text-muted">
                  <span>Lahore home collection</span>
                  <span className="text-success font-semibold">Free (Rs. 0)</span>
                </div>
                <div className="flex items-center justify-between font-headline text-title-md text-ink">
                  <span>Total (pay at visit)</span>
                  <span className="tabular-nums">{formatPkr(subtotal)}</span>
                </div>
                <Link
                  href="/book"
                  onClick={() => setDrawerOpen(false)}
                  className="w-full inline-flex items-center justify-center min-h-[48px] rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md hover:bg-accent-dark"
                >
                  Continue to booking details
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
