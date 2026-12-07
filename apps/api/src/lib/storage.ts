import crypto from 'node:crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

let supabase: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) return null;
  if (!supabase) {
    supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });
  }
  return supabase;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
  'image/webp': 'webp',
};

export async function createPrivateUploadUrl(mimeType: string): Promise<{
  storageKey: string;
  signedUrl: string | null;
  token: string | null;
  configured: boolean;
}> {
  const ext = MIME_TO_EXT[mimeType] ?? 'bin';
  const storageKey = `prescriptions/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const client = getSupabaseClient();
  if (!client) {
    return { storageKey, signedUrl: null, token: null, configured: false };
  }
  const { data, error } = await client.storage
    .from(env.supabasePrivateBucket)
    .createSignedUploadUrl(storageKey);

  if (error || !data) {
    throw new Error(`Supabase signed upload error: ${error?.message ?? 'unknown'}`);
  }
  return {
    storageKey,
    signedUrl: data.signedUrl,
    token: data.token,
    configured: true,
  };
}

export async function createPrivateDownloadUrl(storageKey: string, expiresInSeconds = 300): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.storage
    .from(env.supabasePrivateBucket)
    .createSignedUrl(storageKey, expiresInSeconds);
  if (error || !data) return null;
  return data.signedUrl;
}
