import Head from 'next/head';

export default function RiverSSPay() {
  const actions = [
    ['↗', 'Invia un pagamento', 'Flusso di pagamento tramite provider collegato'],
    ['▣', 'Paga nello Shop', 'Checkout RiverSpend con metodi disponibili'],
    ['⌁', 'Pagamenti rapidi', 'Esperienza pronta per i pagamenti istantanei supportati'],
    ['🌍', 'Pagamenti internazionali', 'Servizi e valute in base ai partner disponibili']
  ];
  return <><Head><title>RiverSSPay | RiverSpend</title><meta name="description" content="RiverSSPay, l’esperienza pagamenti RiverSpend collegata a RiverPay."/><meta name="theme-color" content="#082f49"/></Head>
    <main style={{minHeight:'100vh',background:'linear-gradient(160deg,#082f49,#041323)',color:'#effcff',padding:'28px 16px 52px'}}>
      <div style={{maxWidth:900,margin:'0 auto'}}>
        <a href="/app" style={{color:'#67e8f9',textDecoration:'none'}}>← App RiverSpend</a>
        <header style={{textAlign:'center',padding:'44px 0 30px'}}>
          <img src="/icons/riversspay.svg" alt="RiverSSPay" width="104" height="104" style={{margin:'0 auto 18px'}}/>
          <div style={{color:'#fbbf24',fontWeight:900,letterSpacing:3,fontSize:12}}>FAST · CLEAR · PROTECTED</div>
          <h1 style={{fontSize:'clamp(34px,7vw,56px)',fontWeight:950,margin:'10px 0'}}>RiverSSPay</h1>
          <p style={{maxWidth:640,margin:'0 auto',color:'#c6e8ef',lineHeight:1.7}}>L’esperienza pagamenti RiverSpend: un accesso semplice ai pagamenti e al checkout, con RiverPay come motore di orchestrazione esistente.</p>
        </header>
        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:14}}>
          {actions.map(([icon,title,body])=><article key={title} style={{background:'rgba(255,255,255,.06)',border:'1px solid rgba(103,232,249,.25)',borderRadius:18,padding:20}}><div style={{fontSize:28,color:'#67e8f9'}}>{icon}</div><h2 style={{fontSize:19,fontWeight:900,margin:'10px 0 6px'}}>{title}</h2><p style={{fontSize:13,color:'#c6e8ef',lineHeight:1.6}}>{body}</p></article>)}
        </section>
        <div style={{marginTop:24,padding:18,border:'1px solid rgba(251,191,36,.4)',borderRadius:16,color:'#fef3c7',fontSize:13,lineHeight:1.6}}>RiverSSPay è l’interfaccia di prodotto: RiverPay resta il livello tecnico di pagamento. Questa pagina non esegue trasferimenti autonomi e non duplica il registro contabile. Le operazioni reali dipendono dai provider abilitati e dai relativi controlli.</div>
        <div style={{textAlign:'center',marginTop:24}}><a href="/checkout" style={{display:'inline-block',background:'#fbbf24',color:'#082f49',padding:'12px 20px',borderRadius:999,fontWeight:900,textDecoration:'none'}}>Apri checkout RiverSpend →</a></div>
      </div>
    </main></>;
}
