import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { supabase } from '../../lib/supabase';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      if (!email.trim() || !password) throw new Error('Inserisci email e password.');
      if (mode === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (authError) throw authError;
        await router.replace('/pagamenti');
      } else {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: { emailRedirectTo: window.location.origin + '/auth/callback?next=/pagamenti' }
        });
        if (authError) throw authError;
        if (data.session) await router.replace('/pagamenti');
        else setMessage('Account creato. Controlla la tua email per confermare la registrazione, poi torna qui per accedere.');
      }
    } catch (err) {
      setError(err?.message || 'Accesso non riuscito. Riprova.');
    } finally { setBusy(false); }
  }

  return <>
    <Head><title>Accesso RiverSpend</title><meta name="description" content="Accedi al tuo account RiverSpend." /></Head>
    <main style={{ minHeight:'100vh', display:'grid', placeItems:'center', padding:20, color:'#eefcff', background:'linear-gradient(145deg,#041c2b,#073b4b 55%,#071827)' }}>
      <section style={{ width:'100%', maxWidth:440, padding:24, borderRadius:20, background:'rgba(7,38,54,.96)', border:'1px solid #23566a', boxShadow:'0 16px 40px rgba(0,0,0,.2)' }}>
        <Link href="/pagamenti" style={{ color:'#8de8e7', textDecoration:'none' }}>← Torna a RiverPay</Link>
        <div style={{ color:'#78d9d4', letterSpacing:3, fontSize:12, fontWeight:800, marginTop:26 }}>RIVERSPEND</div>
        <h1 style={{ fontSize:28, margin:'8px 0' }}>{mode === 'login' ? 'Accedi al tuo account' : 'Crea il tuo account'}</h1>
        <p style={{ color:'#b7d5df', lineHeight:1.55 }}>Usa il tuo account RiverSpend per gestire in sicurezza i metodi di pagamento.</p>
        <form onSubmit={submit}>
          <label style={label}>Email
            <input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} style={field} />
          </label>
          <label style={label}>Password
            <input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} value={password} onChange={e=>setPassword(e.target.value)} style={field} />
          </label>
          <button type="submit" disabled={busy} style={button}>{busy ? 'Attendi…' : mode === 'login' ? 'Accedi' : 'Crea account'}</button>
        </form>
        {message && <p role="status" style={notice}>{message}</p>}
        {error && <p role="alert" style={errorStyle}>{error}</p>}
        <button type="button" onClick={()=>{setMode(mode === 'login' ? 'signup' : 'login');setError('');setMessage('');}} style={switchButton}>
          {mode === 'login' ? 'Non hai un account? Registrati' : 'Hai già un account? Accedi'}
        </button>
        <p style={{ color:'#9bb9c5', fontSize:12, lineHeight:1.5, marginTop:18 }}>La registrazione della carta avviene successivamente nella pagina RiverPay tramite il modulo protetto Stripe. Nessun dato della carta viene inserito qui.</p>
      </section>
    </main>
  </>;
}

const label={display:'block',color:'#d0e7ed',fontSize:14,marginTop:16};
const field={display:'block',boxSizing:'border-box',width:'100%',padding:13,marginTop:7,borderRadius:10,border:'1px solid #7da6b6',background:'#f0fbff',color:'#102d3a',fontSize:16};
const button={width:'100%',border:0,borderRadius:12,padding:14,marginTop:20,background:'linear-gradient(90deg,#16b6a8,#1686aa)',color:'white',fontWeight:800,fontSize:16};
const switchButton={display:'block',width:'100%',border:0,background:'transparent',color:'#8de8e7',padding:14,marginTop:8};
const notice={padding:12,borderRadius:10,background:'#0c3b39',color:'#9af0c1',lineHeight:1.5};
const errorStyle={padding:12,borderRadius:10,background:'#512b35',color:'#ffd0d0',lineHeight:1.5};
