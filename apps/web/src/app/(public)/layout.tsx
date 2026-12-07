import React from 'react';
import { fetchHomeBundle } from '@/lib/api';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const bundle = await fetchHomeBundle();

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader settings={bundle.settings} />
      <main className="flex-1">{children}</main>
      <SiteFooter settings={bundle.settings} />
    </div>
  );
}
