import {
  FALLBACK_AREAS,
  FALLBACK_HOME_BUNDLE,
  FALLBACK_PACKAGES,
  FALLBACK_SERVICES,
} from './fallback-data';
import type { AvailableSlot, HomeBundle, PublicArea, PublicPackage, PublicService } from './types';

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
}

export interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string; revalidate?: number; timeoutMs?: number } = {},
): Promise<ApiEnvelope<T>> {
  const url = `${getApiBaseUrl()}${path}`;
  const { token, revalidate, timeoutMs, ...restOptions } = options;
  const headers = new Headers(restOptions.headers);
  if (!headers.has('Content-Type') && restOptions.body && !(restOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isServer = typeof window === 'undefined';
  const effectiveTimeout = timeoutMs ?? (isServer ? 4000 : 65000);

  const fetchOpts: RequestInit = {
    ...restOptions,
    headers,
    credentials: 'include',
    signal: restOptions.signal ?? AbortSignal.timeout(effectiveTimeout),
  };
  if (typeof revalidate === 'number') {
    fetchOpts.next = { revalidate };
  }

  const res = await fetch(url, fetchOpts);
  return (await res.json()) as ApiEnvelope<T>;
}

export async function fetchHomeBundle(): Promise<HomeBundle> {
  try {
    const res = await apiFetch<HomeBundle>('/api/public/home', { revalidate: 60 });
    if (res.ok && res.data && res.data.featuredServices.length > 0) {
      return res.data;
    }
  } catch {
    // Fall back gracefully during static build or when Render backend is offline
  }
  return FALLBACK_HOME_BUNDLE;
}

export async function fetchPublicServices(params: {
  category?: string;
  q?: string;
  sort?: string;
  page?: number;
} = {}): Promise<{ items: PublicService[]; total: number; totalPages: number }> {
  try {
    const search = new URLSearchParams();
    if (params.category) search.set('category', params.category);
    if (params.q) search.set('q', params.q);
    if (params.sort) search.set('sort', params.sort);
    if (params.page) search.set('page', String(params.page));

    const res = await apiFetch<{ items: PublicService[]; total: number; totalPages: number }>(
      `/api/public/services?${search.toString()}`,
      { revalidate: 60 },
    );
    if (res.ok && res.data) return res.data;
  } catch {
    // Fallback
  }
  return { items: FALLBACK_SERVICES, total: FALLBACK_SERVICES.length, totalPages: 1 };
}

export async function fetchPublicServiceBySlug(slug: string): Promise<{
  service: PublicService;
  related: PublicService[];
} | null> {
  try {
    const res = await apiFetch<{ service: PublicService; related: PublicService[] }>(
      `/api/public/services/${encodeURIComponent(slug)}`,
      { revalidate: 60 },
    );
    if (res.ok && res.data) return res.data;
  } catch {
    // Fallback
  }
  const found = FALLBACK_SERVICES.find((s) => s.slug === slug);
  if (!found) return null;
  return {
    service: found,
    related: FALLBACK_SERVICES.filter((s) => s.slug !== slug).slice(0, 3),
  };
}

export async function fetchPublicPackages(): Promise<PublicPackage[]> {
  try {
    const res = await apiFetch<PublicPackage[]>('/api/public/packages', { revalidate: 60 });
    if (res.ok && res.data) return res.data;
  } catch {
    // Fallback
  }
  return FALLBACK_PACKAGES;
}

export async function fetchPublicAreas(): Promise<{ defaultFee: number; areas: PublicArea[] }> {
  try {
    const res = await apiFetch<{ defaultFee: number; areas: PublicArea[] }>('/api/public/areas', {
      cache: 'no-store',
    });
    if (res.ok && res.data) return res.data;
  } catch {
    // Fallback
  }
  return { defaultFee: 0, areas: FALLBACK_AREAS };
}

export async function fetchAvailableSlots(date: string): Promise<{
  date: string;
  isClosed: boolean;
  closureReason?: string | null;
  slots: AvailableSlot[];
}> {
  const res = await apiFetch<{
    date: string;
    isClosed: boolean;
    closureReason?: string | null;
    slots: AvailableSlot[];
  }>(`/api/public/slots?date=${encodeURIComponent(date)}`, { cache: 'no-store' });
  if (res.ok && res.data) return res.data;
  return { date, isClosed: false, slots: [] };
}
