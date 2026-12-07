import type { MetadataRoute } from 'next';
import { fetchPublicPackages, fetchPublicServices } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://laboncall.pk').replace(/\/$/, '');
  const [servicesRes, packages] = await Promise.all([
    fetchPublicServices({ page: 1 }),
    fetchPublicPackages(),
  ]);

  const staticRoutes = ['', '/tests', '/packages', '/track', '/about', '/contact', '/privacy', '/terms'];

  return [
    ...staticRoutes.map((route) => ({
      url: `${siteUrl}${route}`,
      lastModified: new Date(),
    })),
    ...servicesRes.items.map((svc) => ({
      url: `${siteUrl}/tests/${svc.slug}`,
      lastModified: new Date(),
    })),
    ...packages.map((pkg) => ({
      url: `${siteUrl}/packages/${pkg.slug}`,
      lastModified: new Date(),
    })),
  ];
}
