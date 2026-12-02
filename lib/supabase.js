import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// Build-time fallback: allows Next.js page collection to import this module.
// This endpoint/key are deliberately nonfunctional and MUST NOT be used for runtime.
// Runtime configuration is validated before requests are attempted.
const buildPlaceholder = process.env.NODE_ENV === 'production' && !supabaseUrl && !supabasePublishableKey
const client = createClient(
  supabaseUrl || (buildPlaceholder ? 'https://placeholder.supabase.co' : 'https://placeholder.supabase.co'),
  supabasePublishableKey || 'build-only-invalid-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
)

export const supabase = new Proxy(client, {
  get(target, property, receiver) {
    if (!supabaseUrl || !supabasePublishableKey) {
      if (property === 'from' || property === 'storage' || property === 'channel' || property === 'rpc' || property === 'auth') {
        throw new Error(
          'RiverSpaceSignals runtime is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).'
        )
      }
    }
    return Reflect.get(target, property, receiver)
  }
})
