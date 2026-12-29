import Head from 'next/head';

const sections = [
  ['🪙 Monete River', 'Piccoli regali originali RiverSpend per sostenere i creatori in ScrollChat, RiverSpendSocialNetwork e nelle live SpaceSignals. In arrivo: nessun acquisto è attivo.'],
  ['💵 Soldi di Carta del Fiume', 'Banconote regalo originali da 1, 5, 10, 20, 50 e 100. Sono crediti regalo interni RiverSpend: non sono denaro vero e non imitano nessuna valuta.'],
  ['Come guadagna il creatore', 'Proposta dichiarata prima dell’attivazione: il creatore riceve il 70% del valore nominale dei regali, RiverSpend trattiene il 30% per piattaforma, sicurezza e assistenza. Nessuna promessa di guadagno.'],
  ['Pagamenti', 'Nessun pagamento finché pagamenti veri, verifica identità e dati fiscali non sono attivi. Soglia proposta 25 €, pagamento mensile, trattenuta di sicurezza 14 giorni. Solo maggiorenni possono monetizzare.'],
  ['Diritti d’autore', 'Guadagna solo chi pubblica contenuti propri o con licenza. Musica, film e marchi famosi senza licenza vengono rimossi e i guadagni collegati bloccati.'],
  ['Sicurezza', 'Vietati auto-regali, account multipli, carte rubate, visualizzazioni finte e vendita di crediti fuori piattaforma. In caso di chargeback o frode i guadagni possono essere annullati.'],
];

export default function GuadagniCreatori() {
  return <>
    <Head><title>Guadagni creatori | RiverSpend</title><meta name="description" content="Monete River e Soldi di Carta del Fiume: regole guadagni creatori RiverSpend, in arrivo." /></Head>
    <main style={{minHeight:'100vh',background:'linear-gradient(180deg,#c9f5f3,#fff 420px)',color:'#173b43',fontFamily:'Arial,Helvetica,sans-serif',padding:'22px 14px 50px'}}>
      <div style={{maxWidth:900,margin:'auto'}}>
        <a href="/" style={{color:'#087f83',fontWeight:700,textDecoration:'none'}}>← Torna a RiverSpend</a>
        <header style={{background:'rgba(255,255,255,.9)',border:'1px solid #b8e5e1',borderRadius:24,padding:32,marginTop:16}}>
          <div style={{fontSize:12,letterSpacing:2,fontWeight:800,color:'#168589'}}>RIVERSPEND · CREATORI</div>
          <h1>Guadagni creatori</h1>
          <p><strong>In arrivo, nessun acquisto attivo.</strong> Monete River e Soldi di Carta del Fiume saranno attivati solo dopo pagamenti veri, verifica identità e revisione legale e fiscale.</p>
          <p><a href="/tutela" style={{color:'#087f83',fontWeight:700}}>Leggi tutela e diritti d’autore →</a></p>
        </header>
        <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:14,marginTop:18}}>
          {sections.map(([title, body]) => <article key={title} style={{background:'#fff',border:'1px solid #c5e8e4',borderRadius:17,padding:21}}>
            <h2 style={{fontSize:19,color:'#087f83'}}>{title}</h2><p style={{lineHeight:1.6}}>{body}</p>
          </article>)}
        </section>
        <footer style={{marginTop:28,color:'#54777b',fontSize:13}}>RiverSpend · Monete River e Soldi di Carta del Fiume sono originali SpaceSignals by RiverSpend.</footer>
      </div>
    </main>
  </>;
}
