import Head from 'next/head';

export default function RiverSSMoney() {
  const services = [
    ['💶', 'RiverMoney', 'Circuito euro e servizi collegati tramite partner autorizzati'],
    ['🔄', 'Ricariche ecosistema', 'Richieste di ricarica RiverPay e servizi RiverSpend'],
    ['📊', 'Movimenti', 'Storico unificato quando i dati del partner sono disponibili'],
    ['🌌', 'CreditSpace (CS)', 'Credito virtuale dell’ecosistema RiverSpend, separato da euro e RiverMoney'],
    ['🌌', 'CreditSpace (CS)', 'Credito virtuale RiverSpend, separato da euro e RiverMoney'],
    ['🎁', 'River Token', 'Punti promozionali demo separati dal denaro e senza valore monetario']
  ];
  return <><Head><title>RiverSSMoney | RiverSpend</title><meta name="description" content="RiverSSMoney, l’area RiverMoney dell’ecosistema RiverSpend."/><meta name="theme-color" content="#082f49"/></Head>
    <main style={{minHeight:'100vh',background:'linear-gradient(160deg,#082f49,#041323)',color:'#effcff',padding:'28px 16px 52px'}}>
      <div style={{maxWidth:900,margin:'0 auto'}}>
        <a href="/app" style={{color:'#67e8f9',textDecoration:'none'}}>← App RiverSpend</a>
        <header style={{textAlign:'center',padding:'44px 0 30px'}}>
          <img src="/icons/riverssmoney.svg" alt="RiverSSMoney" width="104" height="104" style={{margin:'0 auto 18px'}}/>
          <div style={{color:'#fbbf24',fontWeight:900,letterSpacing:3,fontSize:12}}>YOUR MONEY · YOUR FLOW</div>
          <h1 style={{fontSize:'clamp(34px,7vw,56px)',fontWeight:950,margin:'10px 0'}}>RiverSSMoney</h1>
          <p style={{maxWidth:640,margin:'0 auto',color:'#c6e8ef',lineHeight:1.7}}>Il portafoglio dei servizi RiverMoney: un punto ordinato per consultare ricariche, movimenti e vantaggi dell’ecosistema.</p>
        </header>
        <section aria-labelledby="creditspace-title" style={{marginBottom:20,padding:22,borderRadius:22,background:'radial-gradient(circle at 85% 15%,rgba(103,232,249,.25),transparent 38%),linear-gradient(135deg,#102d58,#10152f 65%,#241747)',border:'1px solid rgba(103,232,249,.42)',boxShadow:'0 18px 48px rgba(0,0,0,.24)'}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><div><div style={{fontSize:11,fontWeight:900,letterSpacing:3,color:'#a5f3fc'}}>RIVERPAY · VIRTUAL CREDITS</div><h2 id="creditspace-title" style={{fontSize:30,fontWeight:950,margin:'8px 0',color:'#f8fafc'}}>🌌 CreditSpace</h2><p style={{margin:0,color:'#c6e8ef',fontSize:13}}>La valuta virtuale d’utilizzo nell’universo RiverSpend</p></div><div style={{padding:'8px 12px',border:'1px solid rgba(251,191,36,.55)',borderRadius:999,color:'#fde68a',fontSize:11,fontWeight:900}}>CS · CREDITO VIRTUALE</div></div>
          <div style={{marginTop:18,padding:16,borderRadius:16,background:'rgba(2,8,23,.5)',border:'1px solid rgba(148,163,184,.2)'}}><div style={{fontSize:10,letterSpacing:2,color:'#a5f3fc',fontWeight:800}}>SALDO CREDITSPACE</div><div style={{fontSize:28,fontWeight:900,marginTop:5}}>Non ancora disponibile</div><p style={{fontSize:12,color:'#cbd5e1',lineHeight:1.55,margin:'8px 0 0'}}>Il registro dei crediti e il saldo personale non sono ancora collegati. Non viene mostrato un saldo inventato e non è possibile acquistare o trasferire CS da questa anteprima.</p></div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:9,marginTop:14}}>{[['＋','Ricarica CS'],['⇄','Invia CS'],['🎁','Regala CS'],['🛍️','Spendi CS']].map(([icon,label])=><div key={label} style={{padding:12,borderRadius:13,background:'rgba(255,255,255,.07)',border:'1px solid rgba(103,232,249,.18)',textAlign:'center',color:'#e0f2fe',fontSize:12,fontWeight:800}}><div style={{fontSize:22,marginBottom:5}}>{icon}</div>{label}<div style={{fontSize:9,color:'#94a3b8',marginTop:4}}>In preparazione</div></div>)}</div>
          <p style={{fontSize:11,color:'#cbd5e1',lineHeight:1.6,margin:'14px 0 0'}}>CreditSpace è progettato come credito virtuale chiuso per servizi e contenuti RiverSpend compatibili. Non è denaro, deposito, conto di pagamento o criptovaluta; non è convertibile in euro né prelevabile. RiverPay gestirà i pagamenti reali solo tramite provider e soggetti autorizzati, quando abilitati.</p>
        </section>
        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:14}}>
          {services.map(([icon,title,body])=><article key={title} style={{background:'rgba(255,255,255,.06)',border:'1px solid rgba(103,232,249,.25)',borderRadius:18,padding:20}}><div style={{fontSize:28}}>{icon}</div><h2 style={{fontSize:19,fontWeight:900,margin:'10px 0 6px'}}>{title}</h2><p style={{fontSize:13,color:'#c6e8ef',lineHeight:1.6}}>{body}</p></article>)}
        </section>
        <div style={{marginTop:24,padding:18,border:'1px solid rgba(251,191,36,.4)',borderRadius:16,color:'#fef3c7',fontSize:13,lineHeight:1.6}}>Anteprima del servizio. Non è un conto bancario né un deposito: nessun saldo reale viene creato o custodito da questa pagina. I fondi reali, se attivati in futuro, saranno gestiti da un partner autorizzato. River Token resta un programma promozionale separato.</div>
        <div style={{textAlign:'center',marginTop:24,display:'flex',gap:10,justifyContent:'center',flexWrap:'wrap'}}><a href="/creditspace" style={{display:'inline-block',background:'#67e8f9',color:'#082f49',padding:'12px 20px',borderRadius:999,fontWeight:900,textDecoration:'none'}}>Apri CreditSpace →</a><a href="/riverssbank" style={{display:'inline-block',background:'#fbbf24',color:'#082f49',padding:'12px 20px',borderRadius:999,fontWeight:900,textDecoration:'none'}}>Vai a RiverSSBank →</a></div>
      </div>
    </main></>;
}
