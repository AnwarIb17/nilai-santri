import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const supabaseConfigured =
  rawUrl.startsWith('https://') &&
  rawKey.length > 20 &&
  !rawUrl.includes('xxxxxxxx') &&
  !rawKey.includes('....');

/** Klien Supabase memakai anon key saja. Service role key tidak boleh ada di frontend. */
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
