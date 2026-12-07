'use client';

const ADMIN_TOKEN_KEY = 'laboncall_admin_token';
const ADMIN_USER_KEY = 'laboncall_admin_user';

export interface AdminUserInfo {
  id: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'operations' | 'support_agent' | 'content_manager';
}

export function getAdminToken(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? undefined;
}

export function getStoredAdminUser(): AdminUserInfo | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(ADMIN_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AdminUserInfo;
  } catch {
    return null;
  }
}

export function saveAdminSession(token: string, user: AdminUserInfo) {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  window.sessionStorage.setItem(ADMIN_USER_KEY, JSON.stringify(user));
}

export function clearAdminSession() {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  window.sessionStorage.removeItem(ADMIN_USER_KEY);
}
