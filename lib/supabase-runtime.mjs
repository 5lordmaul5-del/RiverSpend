const CONFIGURATION_MESSAGE = 'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and a publishable or anon key.';

export function readSupabaseConfig(env = {
  // Keep these direct references so Next.js can inline public environment values
  // in client bundles. Passing process.env as an opaque object is not inlined.
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
}) {
  const url = typeof env.NEXT_PUBLIC_SUPABASE_URL === 'string' ? env.NEXT_PUBLIC_SUPABASE_URL.trim() : '';
  const keyCandidates = [env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, env.NEXT_PUBLIC_SUPABASE_ANON_KEY];
  const key = keyCandidates.find((candidate) => typeof candidate === 'string' && candidate.trim())?.trim() || '';
  return { url, key, configured: Boolean(url && key) };
}

function unavailableResult() {
  const error = new Error(CONFIGURATION_MESSAGE);
  error.name = 'SupabaseConfigurationError';
  return { data: null, error };
}

function unavailableQuery() {
  const result = unavailableResult();
  let query;
  query = new Proxy({}, {
    get(_target, property) {
      if (property === 'then') return (resolve, reject) => Promise.resolve(result).then(resolve, reject);
      if (property === 'single' || property === 'maybeSingle') return () => Promise.resolve(result);
      if (property === 'throwOnError') return () => query;
      if (property === 'count') return 0;
      return () => query;
    }
  });
  return query;
}

export function createUnavailableSupabase() {
  const result = unavailableResult();
  const subscription = { unsubscribe() {} };
  return {
    auth: {
      getUser: async () => ({ data: { user: null }, error: result.error }),
      getSession: async () => ({ data: { session: null }, error: result.error }),
      onAuthStateChange: () => ({ data: { subscription } }),
      signInWithPassword: async () => result,
      signInWithOtp: async () => result,
      signUp: async () => result,
      signOut: async () => result,
      resetPasswordForEmail: async () => result,
      updateUser: async () => result,
    },
    from: () => unavailableQuery(),
    rpc: async () => result,
    storage: {
      from: () => ({
        upload: async () => result,
        download: async () => result,
        remove: async () => result,
        createSignedUrl: async () => result,
        getPublicUrl: () => ({ data: { publicUrl: null }, error: result.error }),
      }),
    },
  };
}
