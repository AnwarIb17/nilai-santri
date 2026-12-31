import type { Backend } from './backend';
import { localBackend } from './backendLocal';
import { supabaseBackend } from './backendSupabase';
import { supabaseConfigured } from './supabaseClient';

/** Backend dipilih otomatis: Supabase bila env terisi, data lokal bila belum. */
export const api: Backend = supabaseConfigured ? supabaseBackend : localBackend;
export const modeAplikasi: 'local' | 'supabase' = supabaseConfigured ? 'supabase' : 'local';
export const supabaseSiap = supabaseConfigured;
