import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { supabase } from '../../lib/supabase';

export default function SpaceSignalsAuthCallback() {
  const router = useRouter();
  const [message, setMessage] = useState('Verifica del link di accesso…');

  useEffect(() => {
    if (!router.isReady) return;
    let active = true;
    let finished = false;
    const finish = async () => {
      if (finished) return;
      finished = true;
      try {
        const params = new URLSearchParams(window.location.search);
        const tokenHash = params.get('token_hash');
        const type = params.get('type') || 'email';
        const code = params.get('code');
        if (tokenHash) {
          const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          if (error) throw error;
        } else if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }
        // In the implicit flow, supabase-js detects the access token in the URL fragment.
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data?.session) throw new Error('Il link non ha creato una sessione. Richiedi un nuovo link da SpaceSignals.');
        if (active) {
          setMessage('Accesso riuscito. Apro SpaceSignals…');
          await router.replace('/riverspace-signals');
        }
      } catch (error) {
        if (active) setMessage(error?.message || 'Link non valido o scaduto. Torna a SpaceSignals e richiedi un nuovo link.');
      }
    };
    void finish();
    return () => { active = false; };
  }, [router.isReady, router]);

  return <>
    <Head><title>Accesso SpaceSignals · RiverSpend</title><meta name="robots" content="noindex,nofollow" /></Head>
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#06131b' }}>
      <section style={{ width: '100%', maxWidth: 420, padding: 28, borderRadius: 24, background: '#fff', textAlign: 'center', color: '#073b4c' }}>
        <div style={{ fontSize: 44, marginBottom: 12 }}>🌊</div>
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>SpaceSignals</h1>
        <p role="status" style={{ marginTop: 12, lineHeight: 1.6 }}>{message}</p>
        <a href="/riverspace-signals" style={{ display: 'inline-block', marginTop: 20, color: '#087e8b', textDecoration: 'underline' }}>Torna a SpaceSignals</a>
      </section>
    </main>
  </>;
}
