import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword, createSessionToken, verifySessionCookie } from '../src/lib/auth.js';

describe('@laboncall/api auth utilities', () => {
  it('hashes and verifies staff passwords with scrypt', async () => {
    const hash = await hashPassword('SecureLahore2026!');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('SecureLahore2026!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('creates and verifies HMAC-signed session cookies', () => {
    const { rawId, signedCookie } = createSessionToken();
    expect(verifySessionCookie(signedCookie)).toBe(rawId);
    expect(verifySessionCookie(`${rawId}.tampered`)).toBeNull();
    expect(verifySessionCookie(undefined)).toBeNull();
  });
});
