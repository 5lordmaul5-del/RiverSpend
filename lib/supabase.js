import { createClient } from '@supabase/supabase-js';
import { readSupabaseConfig, createUnavailableSupabase } from './supabase-runtime.mjs';

const config = readSupabaseConfig();

export const supabaseConfigured = config.configured;

// Keep pages importable during build even when runtime Supabase credentials are
// unavailable. The fallback never performs network requests and fails closed.
export const supabase = config.configured
  ? createClient(config.url, config.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : createUnavailableSupabase();
