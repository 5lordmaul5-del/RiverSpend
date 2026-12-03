import Head from 'next/head';
import { useCallback, useEffect, useState } from 'react';

const styles = {
  page: { minHeight:'100vh', background:'radial-gradient(circle at 15% 0%,#164e63 0,transparent 34%),radial-gradient(circle at 90% 15%,#312e81 0,transparent 32%),linear-gradient(160deg,#061629,#080d20 70%,#111827)', color:'#effcff', padding:'22px 15px 48px' },
  shell: { maxWidth:980, margin:'0 auto' },
  panel: { background:'rgba(8,25,48,.82)', border:'1px solid rgba(103,232,249,.22)', borderRadius:22, padding:20, boxShadow:'0 18px 50px rgba(0,0,0,.24)' },
  button: { border:0, borderRadius:13, padding:'13px 16px', fontWeight:900, cursor:'pointer' }
};

export default function CreditSpace() {
  const [balance,setBalance]=useState(null), [entries,setEntries]=useState([]), [amount,setAmount]=useState('100');
  const [token,setToken]=useState(''), [status,setStatus]=useState('Caricamento…'), [busy,setBusy]=useState(false);
  const [sandbox,setSandbox]=useState(false);

  const load=useCallback(async (authToken) => {
    try {
      const r=await fetch('/api/creditspace',{headers:{Authorization:'Bearer '+authToken}});
      const j=await r.json();
      if(!r.ok) throw new Error(j.error||'Impossibile caricare CreditSpace');
      setBalance(j.balance); setEntries(j.entries||[]); setStatus('Registro collegato · '+j.entries.length+' movimenti');
    } catch(e) { setBalance(null); setStatus(e.message+' — accedi all’app e verifica la migrazione database.'); }
  },[]);

  useEffect(()=>{
    try {
      const raw=localStorage.getItem('supabase.auth.token');
      if(raw){ const parsed=JSON.parse(raw); const session=parsed?.currentSession||parsed?.session||parsed; if(session?.access_token){setToken(session.access_token);load(session.access_token);} else setStatus('Accedi a RiverSpend per collegare il tuo portafoglio.'); }
      else setStatus('Apri questa sezione dalla sessione RiverSpend autenticata.');
    } catch { setStatus('Sessione non rilevata: apri CreditSpace dall’app RiverSpend.'); }
  },[load]);

  async function operate(action) {
    const n=Number(amount);
    if(!token || !Number.isSafeInteger(n) || n<=0) return setStatus('Accedi e inserisci una quantità CS intera valida.');
    setBusy(true);
    try {
      const r=await fetch('/api/creditspace',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action,amount:n,idempotencyKey:'cs-'+action+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,9)})});
      const j=await r.json(); if(!r.ok) throw new Error(j.error||'Operazione non riuscita');
      setStatus(j.message); await load(token);
    } catch(e){setStatus(e.message);}
    finally{setBusy(false);}
  }

  return <><Head><title>CreditSpace | RiverSpend</title><meta name="theme-color" content="#071426"/><meta name="description" content="Portafoglio CreditSpace RiverSpend."/></Head>
    <main style={styles.page}><div style={styles.shell}>
      <a href="/riverssmoney" style={{color:'#67e8f9',textDecoration:'none',fontWeight:800}}>← RiverSSMoney</a>
      <header style={{textAlign:'center',padding:'32px 0 24px'}}>
        <div style={{fontSize:12,letterSpacing:4,color:'#fbbf24',fontWeight:900}}>RIVERPAY · RIVERSSMONEY</div>
        <div style={{fontSize:52,margin:'12px 0'}}>🌌</div><h1 style={{fontSize:'clamp(36px,8vw,58px)',fontWeight:950,margin:0}}>CreditSpace</h1>
        <p style={{color:'#c6e8ef',lineHeight:1.6}}>Il tuo spazio di crediti virtuali nell’universo RiverSpend</p>
      </header>
      <section style={{...styles.panel,background:'linear-gradient(130deg,rgba(8,47,73,.96),rgba(30,27,75,.94))'}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}><span style={{color:'#a5f3fc',fontSize:12,fontWeight:900,letterSpacing:2}}>SALDO DISPONIBILE</span><span style={{border:'1px solid rgba(251,191,36,.5)',color:'#fde68a',borderRadius:999,padding:'6px 11px',fontSize:11,fontWeight:900}}>UNITÀ CS</span></div>
        <div style={{fontSize:'clamp(42px,10vw,64px)',fontWeight:950,margin:'10px 0'}}>{balance===null?'—':balance.toLocaleString('it-IT')} <span style={{fontSize:20,color:'#a5f3fc'}}>CS</span></div>
        <div style={{fontSize:12,color:'#cbd5e1'}}>Il saldo viene letto dal registro server, mai calcolato dal browser.</div>
      </section>
      <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:13,marginTop:14}}>
        <article style={styles.panel}><div style={{fontSize:27}}>＋</div><h2 style={{fontSize:19,margin:'8px 0'}}>Ricarica di prova</h2><p style={{fontSize:13,color:'#c6e8ef',lineHeight:1.5}}>Aggiunge CS dimostrativi al tuo profilo. Nessun acquisto e nessun denaro reale.</p><button disabled={busy} onClick={()=>operate('sandbox_grant')} style={{...styles.button,width:'100%',background:'#fbbf24',color:'#082f49'}}>Accredita CS test</button></article>
        <article style={styles.panel}><div style={{fontSize:27}}>🛍️</div><h2 style={{fontSize:19,margin:'8px 0'}}>Spendi CS</h2><p style={{fontSize:13,color:'#c6e8ef',lineHeight:1.5}}>Simula una spesa nell’ecosistema e registra l’addebito nel ledger.</p><button disabled={busy} onClick={()=>operate('spend')} style={{...styles.button,width:'100%',background:'#67e8f9',color:'#082f49'}}>Esegui spesa test</button></article>
      </section>
      <section style={{...styles.panel,marginTop:14}}>
        <h2 style={{fontSize:20,margin:'0 0 12px'}}>Quantità CS</h2><input value={amount} onChange={e=>setAmount(e.target.value)} inputMode="numeric" type="number" min="1" step="1" style={{width:'100%',boxSizing:'border-box',padding:14,borderRadius:12,border:'1px solid rgba(103,232,249,.35)',background:'#071426',color:'#fff',fontSize:18}}/>
        <p role="status" aria-live="polite" style={{fontSize:12,color:'#fde68a',lineHeight:1.6,marginBottom:0}}>{status}</p>
      </section>
      <section style={{...styles.panel,marginTop:14}}>
        <h2 style={{fontSize:20,margin:'0 0 14px'}}>Movimenti recenti</h2>
        {entries.length===0?<p style={{color:'#94a3b8',fontSize:13}}>Nessun movimento registrato. Dopo l’attivazione della migrazione, qui apparirà lo storico reale del registro di prova.</p>:entries.map(e=><div key={e.id} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'12px 0',borderBottom:'1px solid rgba(148,163,184,.16)'}}><div><div style={{fontWeight:800,fontSize:13}}>{e.description}</div><div style={{fontSize:11,color:'#94a3b8'}}>{new Date(e.created_at).toLocaleString('it-IT')}</div></div><div style={{textAlign:'right',fontWeight:900,color:e.entry_type==='spend'?'#fca5a5':'#86efac'}}>{e.entry_type==='spend'?'−':'+'}{e.amount} CS<div style={{fontSize:10,color:'#94a3b8'}}>Saldo: {e.balance_after}</div></div></div>)}
      </section>
      <footer style={{textAlign:'center',fontSize:11,color:'#94a3b8',lineHeight:1.6,padding:'18px 4px'}}>CreditSpace è un credito virtuale chiuso, separato da euro e RiverMoney. Non è convertibile, prelevabile o trasferibile in denaro. Gli accrediti e gli addebiti mostrati sono esclusivamente di test. Le ricariche acquistate, i pagamenti e gli eventuali trasferimenti tra utenti restano disattivati fino alle verifiche tecniche e normative.</footer>
    </div></main></>;
}
