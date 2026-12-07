import React from 'react';
import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center px-lg py-3xl">
      <div className="max-w-[480px] bg-background rounded-md border border-border p-2xl text-center shadow-[0_8px_24px_rgba(15,42,61,0.12)] flex flex-col items-center gap-md">
        <div className="w-[56px] h-[56px] rounded-pill bg-primary-tint text-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
            biotech
          </span>
        </div>
        <h1 className="font-headline text-headline-md-mobile text-ink">Page not found</h1>
        <p className="font-body text-body-md text-muted">
          We couldn&apos;t find the page or lab test you were looking for.
        </p>
        <div className="flex flex-wrap justify-center gap-sm pt-sm">
          <Link
            href="/"
            className="min-h-[44px] px-xl rounded-pill bg-primary text-on-primary font-body text-body-sm font-semibold inline-flex items-center justify-center"
          >
            Back to Home
          </Link>
          <Link
            href="/tests"
            className="min-h-[44px] px-xl rounded-pill border border-primary text-primary font-body text-body-sm font-semibold inline-flex items-center justify-center"
          >
            Browse Lab Tests
          </Link>
        </div>
      </div>
    </div>
  );
}
