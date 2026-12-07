import React from 'react';
import Link from 'next/link';
import { fetchPublicPackages } from '@/lib/api';
import { PackageCard } from '@/components/public/PackageCard';

export const revalidate = 60;

export default async function PackagesPage() {
  const packages = await fetchPublicPackages();

  return (
    <div className="bg-surface py-2xl md:py-3xl min-h-[70vh]">
      <div className="max-w-[1200px] mx-auto px-lg md:px-xl flex flex-col gap-xl">
        <div className="flex flex-col gap-sm">
          <nav aria-label="Breadcrumb" className="font-body text-body-sm text-muted flex items-center gap-xs">
            <Link href="/" className="hover:text-primary">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-ink font-medium">Health Packages</span>
          </nav>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-ink">
            Health Checkup Packages
          </h1>
          <p className="font-body text-body-md text-muted">
            Curated test bundles for families and seniors in Lahore—with built-in bundle savings and free home collection.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-xl items-stretch">
          {packages.map((pkg) => (
            <PackageCard key={pkg.id} pkg={pkg} />
          ))}
        </div>
      </div>
    </div>
  );
}
