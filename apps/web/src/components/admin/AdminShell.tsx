'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import {
  type AdminUserInfo,
  clearAdminSession,
  getAdminToken,
  getStoredAdminUser,
  saveAdminSession,
} from '@/lib/admin-auth';

export function AdminShell({
  children,
  pendingCount = 0,
}: {
  children: React.ReactNode;
  pendingCount?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AdminUserInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isLoginPage = pathname === '/admin/login';

  useEffect(() => {
    if (isLoginPage) {
      setChecking(false);
      return;
    }

    const stored = getStoredAdminUser();
    if (stored) setUser(stored);

    apiFetch<AdminUserInfo>('/api/admin/auth/me', { token: getAdminToken() })
      .then((res) => {
        if (!res.ok || !res.data) {
          clearAdminSession();
          router.replace('/admin/login');
          return;
        }
        setUser(res.data);
        const token = getAdminToken();
        if (token) saveAdminSession(token, res.data);
      })
      .catch(() => {
        if (!stored) router.replace('/admin/login');
      })
      .finally(() => setChecking(false));
  }, [isLoginPage, router]);

  if (isLoginPage) return <>{children}</>;
  if (checking && !user) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center font-body text-body-md text-muted">
        Loading Lab on Call Admin...
      </div>
    );
  }

  const initials = (user?.fullName ?? 'SA')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navLinks = [
    { href: '/admin', label: 'Dashboard', icon: 'dashboard', exact: true },
    { href: '/admin/bookings', label: 'Bookings', icon: 'event_note', badge: pendingCount },
    { href: '/admin/catalog', label: 'Catalog & Prices', icon: 'science' },
    { href: '/admin/schedule', label: 'Schedule & Areas', icon: 'schedule' },
    { href: '/admin/content', label: 'Site Content', icon: 'web' },
  ];

  async function handleLogout() {
    await apiFetch('/api/admin/auth/logout', { method: 'POST', token: getAdminToken() }).catch(() => {});
    clearAdminSession();
    router.replace('/admin/login');
  }

  const sidebarContent = (
    <>
      <div className="flex flex-col gap-xl">
        <div className="flex items-center gap-sm px-sm">
          <div className="w-[32px] h-[32px] rounded-sm bg-primary text-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              biotech
            </span>
          </div>
          <div>
            <span className="font-headline text-title-md text-on-ink block leading-none">Lab on Call</span>
            <span className="font-label text-label-md text-on-ink/60">Admin Portal</span>
          </div>
        </div>

        <nav aria-label="Admin navigation" className="flex flex-col gap-xs">
          {navLinks.map((item) => {
            const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={
                  active
                    ? 'flex items-center justify-between min-h-[44px] px-md rounded-sm bg-primary text-on-primary font-body text-body-sm font-semibold'
                    : 'flex items-center justify-between min-h-[44px] px-md rounded-sm text-on-ink/80 hover:bg-on-ink/10 hover:text-on-ink font-body text-body-sm font-medium'
                }
              >
                <span className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-sm py-xs rounded-pill bg-warning text-on-warning font-label text-label-md tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="pt-md border-t border-on-ink/15 flex items-center justify-between gap-sm px-sm">
        <div className="flex items-center gap-sm min-w-0">
          <div className="w-9 h-9 rounded-pill bg-primary-dark text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="font-body text-body-sm font-semibold text-on-ink truncate">
              {user?.fullName ?? 'Staff'}
            </p>
            <p className="font-body text-body-sm text-on-ink/60 truncate capitalize">
              {(user?.role ?? 'admin').replace('_', ' ')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          title="Sign out"
          aria-label="Sign out"
          className="w-9 h-9 rounded-sm text-on-ink/70 hover:text-on-ink hover:bg-on-ink/10 flex items-center justify-center shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">logout</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="bg-surface text-on-surface font-body antialiased min-h-screen flex">
      {/* Desktop Navy Sidebar (240px) */}
      <aside className="hidden lg:flex flex-col justify-between w-[240px] shrink-0 bg-ink text-on-ink min-h-screen p-lg sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-ink/50 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="flex flex-col justify-between w-[260px] bg-ink text-on-ink min-h-screen p-lg">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile header bar */}
        <div className="lg:hidden bg-ink text-on-ink px-lg h-[56px] flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open admin menu"
            className="w-10 h-10 rounded-sm flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[24px]">menu</span>
          </button>
          <span className="font-headline text-title-md">Lab on Call Admin</span>
          <span className="w-10" />
        </div>

        {children}
      </div>
    </div>
  );
}
