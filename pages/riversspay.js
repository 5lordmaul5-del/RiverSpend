import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const METHODS = [
  ['card', 'Carta di credito o debito'],
  ['prepaid', 'Carta prepagata (incl. carte compatibili)'],
  ['sepa_credit_transfer', 'Bonifico SEPA'],
  ['sepa_instant', 'Bonifico SEPA istantaneo'],
  ['open_banking', 'Pagamento da conto · Open Banking'],
  ['wallet', 'Wallet digitale']
];

export default function RiverSSPay() {
  const [session, setSession] = useState(null);
  const [orderId, setOrderId] = useState('');
  const [method, setMethod] = useState('card');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [intents, setIntents] = useState([]);

  async function load(token) {
    const response = await fetch('/api/payments/intents', { headers: { Authorization: 'Bearer ' + token } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Registro RiverPay non disponibile.');
    setIntents(data.intents || []);
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data?.session || null);
      if (data?.session?.access_token) load(data.session.access_token).catch((e) => setError(e.message));
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => {
      if (!alive) return;
      setSession(current || null);
      if (current?.access_token) load(current.access_token).catch((e) => setError(e.message));
      else setIntents([]);
    });
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  async function createIntent(event) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      if (!session?.access_token) throw new Error('Apri RiverPay con la sessione RiverSpend attiva.');
      if (!orderId.trim()) throw new Error('Inserisci il codice dell’ordine creato nel checkout.');
      const response = await fetch('/api/payments/intents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ orderId: orderId.trim(), method })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Non è stato possibile registrare la richiesta.');
      setMessage(data.message || 'Richiesta RiverPay registrata.');
      await load(session.access_token);
    } catch (e) { setError(e.message || 'Errore RiverPay.'); }
    finally { setBusy(false); }
  }

  return <>
    <Head><title>RiverPay · RiverSpend</title><meta name="description" content="RiverPay, il checkout unificato RiverSpend."/></Head>
    <main style={{minHeight:'100vh',background:'linear-gradient(160deg,#082f49,#041323)',color:'#effcff',padding:'26px 16px 52px'}}>
      <div style={{maxWidth:900,margin:'0 auto'}}>
        <Link href="/app" style={{color:'#67e8f9',textDecoration:'none'}}>← App RiverSpend</Link>
        <header style={{textAlign:'center',padding:'36px 0 24px'}}>
          <img src="/icons/riversspay.svg" alt="RiverPay" width="92" height="92" style={{margin:'0 auto 14px'}}/>
          <div style={{color:'#fbbf24',fontWeight:900,letterSpacing:3,fontSize:12}}>ONE CHECKOUT · MANY PAYMENT METHODS</div>
          <h1 style={{fontSize:'clamp(34px,7vw,54px)',fontWeight:950,margin:'8px 0'}}>RiverPay</h1>
          <p style={{maxWidth:650,margin:'0 auto',color:'#c6e8ef',lineHeight:1.7}}>Un unico accesso ai pagamenti di RiverSpendShop e delle campagne RS Spons. RiverPay registra la richiesta; il denaro viene considerato ricevuto solo dopo conferma verificata del prestatore di pagamento.</p>
        </header>

        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12,marginBottom:18}}>
          {METHODS.map(([id,label])=><div key={id} style={{background:'rgba(255,255,255,.055)',border:'1px solid rgba(103,232,249,.22)',borderRadius:14,padding:14}}><strong>{label}</strong><div style={{color:'#eabf56',fontSize:11,marginTop:6}}>Disponibilità reale subordinata al provider</div></div>)}
        </section>

        <section style={{background:'rgba(9,43,57,.86)',border:'1px solid #286273',borderRadius:18,padding:20}}>
          <h2 style={{fontSize:22,fontWeight:900,margin:'0 0 8px'}}>Registra una richiesta di pagamento</h2>
          <p style={{color:'#b7d1dc',fontSize:13,lineHeight:1.6}}>Crea prima l’ordine da <Link href="/checkout" style={{color:'#65dfd0'}}>Checkout RiverSpend</Link>, poi inserisci qui il codice ordine e scegli il metodo. Questa fase registra soltanto una richiesta non pagata: non effettua addebiti o bonifici.</p>
          <form onSubmit={createIntent} style={{display:'grid',gap:12}}>
            <label style={{display:'grid',gap:6,fontSize:13,fontWeight:700}}>Codice ordine
              <input value={orderId} onChange={(e)=>setOrderId(e.target.value)} placeholder="Incolla il codice ordine" required style={field}/>
            </label>
            <label style={{display:'grid',gap:6,fontSize:13,fontWeight:700}}>Metodo richiesto
              <select value={method} onChange={(e)=>setMethod(e.target.value)} style={field}>{METHODS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
            </label>
            <button type="submit" disabled={!session || busy} style={{border:0,borderRadius:12,padding:14,background:'#62dfc9',color:'#052331',fontWeight:900,fontSize:15,opacity:(!session || busy) ? .55 : 1}}>{busy?'Registrazione...':'Registra richiesta RiverPay'}</button>
          </form>
          {!session && <p style={{color:'#eabf56',fontSize:13}}>Accedi allo Shop con il tuo account RiverSpend per consultare e registrare richieste.</p>}
          {message && <p role="status" style={{color:'#8ee8c8',lineHeight:1.6}}>{message}</p>}
          {error && <p role="alert" style={{color:'#ffb4a9',lineHeight:1.6}}>{error}</p>}
        </section>

        <section style={{marginTop:20,background:'rgba(9,43,57,.75)',border:'1px solid #286273',borderRadius:18,padding:20}}>
          <h2 style={{fontSize:21,fontWeight:900,margin:'0 0 12px'}}>Le mie richieste</h2>
          {!session ? <p style={muted}>Registro personale disponibile con sessione attiva.</p> : intents.length===0 ? <p style={muted}>Nessuna richiesta registrata, oppure migrazione RiverFinance non ancora applicata.</p> : <div style={{display:'grid',gap:9}}>{intents.map((item)=><article key={item.id} style={{background:'#071e2b',border:'1px solid #286273',borderRadius:12,padding:12}}><div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><strong>{item.method.replaceAll('_',' ')}</strong><strong>{Number(item.amount).toFixed(2)} {item.currency}</strong></div><div style={{color:'#b7d1dc',fontSize:12,marginTop:5}}>Ordine {item.order_reference} · Stato: {item.status} · {new Date(item.created_at).toLocaleString('it-IT')}</div></article>)}</div>}
        </section>

        <section style={{marginTop:18,padding:16,border:'1px solid rgba(251,191,36,.4)',borderRadius:14,color:'#fef3c7',fontSize:13,lineHeight:1.7}}>
          <strong>Trasparenza.</strong> Le richieste create in questa versione restano nello stato “created”: non sono pagamenti completati. Per attivare carte, prepagate, bonifici SEPA/istantanei e Open Banking occorrono contratti, credenziali server e webhook verificati di uno o più PSP/EMI autorizzati. RiverSpend non chiede mai password di home banking né memorizza CVV o numeri completi di carta.
        </section>
        <div style={{display:'flex',gap:16,flexWrap:'wrap',marginTop:20}}><Link href="/riverssbank" style={{color:'#65dfd0'}}>Apri RiverBank ↗</Link><Link href="/checkout" style={{color:'#65dfd0'}}>Torna al checkout ↗</Link><Link href="/" style={{color:'#65dfd0'}}>RiverSpendShop ↗</Link></div>
      </div>
    </main>
  </>;
}

const field={width:'100%',boxSizing:'border-box',border:'1px solid #397183',borderRadius:10,padding:12,background:'#071e2b',color:'#effcff',fontSize:15};
const muted={color:'#b7d1dc',fontSize:13,lineHeight:1.6};
