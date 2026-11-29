import test from 'node:test';
import assert from 'node:assert/strict';
import { readSupabaseConfig, createUnavailableSupabase } from './supabase-runtime.mjs';

test('missing Supabase variables produce an unconfigured result without throwing', () => {
  assert.deepEqual(readSupabaseConfig({}), { url: '', key: '', configured: false });
});

test('publishable key is accepted and whitespace is trimmed', () => {
  assert.deepEqual(readSupabaseConfig({
    NEXT_PUBLIC_SUPABASE_URL: ' https://example.supabase.co ',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: ' key ',
  }), { url: 'https://example.supabase.co', key: 'key', configured: true });
});

test('anon key is accepted as a compatibility fallback', () => {
  assert.deepEqual(readSupabaseConfig({
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  }), { url: 'https://example.supabase.co', key: 'anon', configured: true });
});

test('a URL or key alone never enables the client', () => {
  assert.equal(readSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' }).configured, false);
  assert.equal(readSupabaseConfig({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'key' }).configured, false);
});

test('default config reads the statically referenced public environment variables', () => {
  const names = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'];
  const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = ' https://default.example.supabase.co ';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = ' default-key ';
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    assert.deepEqual(readSupabaseConfig(), {
      url: 'https://default.example.supabase.co',
      key: 'default-key',
      configured: true,
    });
  } finally {
    for (const name of names) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  }
});

test('unavailable auth returns no user and a configuration error', async () => {
  const client = createUnavailableSupabase();
  const result = await client.auth.getUser();
  assert.equal(result.data.user, null);
  assert.equal(result.error.name, 'SupabaseConfigurationError');
});

test('OTP sign-in is safely rejected when Supabase is not configured', async () => {
  const client = createUnavailableSupabase();
  const result = await client.auth.signInWithOtp({ email: 'test@example.invalid' });
  assert.equal(result.data, null);
  assert.equal(result.error.name, 'SupabaseConfigurationError');
  assert.match(result.error.message, /Supabase is not configured/);
});

test('unavailable query builder is chainable and resolves a configuration error', async () => {
  const client = createUnavailableSupabase();
  const result = await client.from('products').select('id').eq('status', 'published').order('id');
  assert.equal(result.data, null);
  assert.equal(result.error.name, 'SupabaseConfigurationError');
  const single = await client.from('profiles').select('id').maybeSingle();
  assert.equal(single.data, null);
  assert.equal(single.error.name, 'SupabaseConfigurationError');
});

test('unavailable RPC and auth listeners fail closed without network access', async () => {
  const client = createUnavailableSupabase();
  const rpc = await client.rpc('example');
  assert.equal(rpc.data, null);
  assert.equal(rpc.error.name, 'SupabaseConfigurationError');
  const listener = client.auth.onAuthStateChange();
  assert.equal(typeof listener.data.subscription.unsubscribe, 'function');
});
