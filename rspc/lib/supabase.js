import { createClient } from '@supabase/supabase-js';
import { readSupabaseConfig, createUnavailableSupabase } from '../../lib/supabase-runtime.mjs';

const config = readSupabaseConfig();

export const supabaseConfigured = config.configured;
export const supabase = config.configured
  ? createClient(config.url, config.key)
  : createUnavailableSupabase();
