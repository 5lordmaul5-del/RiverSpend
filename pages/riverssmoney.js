import Head from 'next/head';

export default function RiverSSMoney() {
  const services = [
    ['💶', 'RiverMoney', 'Circuito euro e servizi collegati tramite partner autorizzati'],
    ['🔄', 'Ricariche ecosistema', 'Richieste di ricarica RiverPay e servizi RiverSpend'],
    ['📊', 'Movimenti', 'Storico unificato quando i dati del partner sono disponibili'],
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
        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:14}}>
          {services.map(([icon,title,body])=><article key={title} style={{background:'rgba(255,255,255,.06)',border:'1px solid rgba(103,232,249,.25)',borderRadius:18,padding:20}}><div style={{fontSize:28}}>{icon}</div><h2 style={{fontSize:19,fontWeight:900,margin:'10px 0 6px'}}>{title}</h2><p style={{fontSize:13,color:'#c6e8ef',lineHeight:1.6}}>{body}</p></article>)}
        </section>
        <div style={{marginTop:24,padding:18,border:'1px solid rgba(251,191,36,.4)',borderRadius:16,color:'#fef3c7',fontSize:13,lineHeight:1.6}}>Anteprima del servizio. Non è un conto bancario né un deposito: nessun saldo reale viene creato o custodito da questa pagina. I fondi reali, se attivati in futuro, saranno gestiti da un partner autorizzato. River Token resta un programma promozionale separato.</div>
        <div style={{textAlign:'center',marginTop:24}}><a href="/riverssbank" style={{display:'inline-block',background:'#fbbf24',color:'#082f49',padding:'12px 20px',borderRadius:999,fontWeight:900,textDecoration:'none'}}>Vai a RiverSSBank →</a></div>
      </div>
    </main></>;
}
