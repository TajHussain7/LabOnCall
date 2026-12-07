'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { type AdminUserInfo, saveAdminSession } from '@/lib/admin-auth';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ token: string; user: AdminUserInfo }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok || !res.data) {
        setErrorMsg(res.error?.message ?? 'Invalid credentials.');
        return;
      }
      saveAdminSession(res.data.token, res.data.user);
      router.replace('/admin');
    } catch {
      setErrorMsg('Cannot reach the backend API. Ensure the Render API server is running.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center px-lg py-2xl">
      <div className="w-full max-w-[420px] bg-background rounded-md border border-border p-xl md:p-2xl shadow-[0_8px_24px_rgba(15,42,61,0.12)] flex flex-col gap-xl">
        <div className="flex items-center gap-sm">
          <div className="w-[40px] h-[40px] rounded-sm bg-primary text-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              biotech
            </span>
          </div>
          <div>
            <h1 className="font-headline text-headline-sm-mobile text-ink">Lab on Call Admin</h1>
            <p className="font-body text-body-sm text-muted">Staff portal sign in</p>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-sm border border-danger bg-accent-tint p-md font-body text-body-sm text-danger">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-md">
          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-ink">Staff email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@laboncall.pk"
              className="h-[48px] rounded-sm border border-border bg-background px-lg text-body-md text-ink focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
            />
          </label>
          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-ink">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="h-[48px] rounded-sm border border-border bg-background px-lg text-body-md text-ink focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/35"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="mt-sm min-h-[48px] rounded-pill bg-primary text-on-primary font-body text-body-md font-semibold hover:bg-primary-dark disabled:opacity-45"
          >
            {loading ? 'Signing in...' : 'Sign in to Admin Portal'}
          </button>
        </form>
      </div>
    </div>
  );
}
