import React from 'react';
import { fetchHomeBundle, fetchPublicPackages, fetchPublicServices } from '@/lib/api';
import { TestsListingClient } from './TestsListingClient';

export const revalidate = 60;

export default async function TestsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const [bundle, servicesRes, packages] = await Promise.all([
    fetchHomeBundle(),
    fetchPublicServices({ page: 1 }),
    fetchPublicPackages(),
  ]);

  return (
    <TestsListingClient
      initialServices={servicesRes.items}
      initialPackages={packages}
      categories={bundle.categories}
      initialCategory={sp.category ?? 'all'}
      initialQuery={sp.q ?? ''}
    />
  );
}
