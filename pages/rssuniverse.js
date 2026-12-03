import Head from 'next/head';

const worlds = [
  { icon: '🛍️', name: 'RiverSpendShop', area: 'Commercio', text: 'Marketplace, venditori, prodotti, offerte e servizi locali.', href: '/' },
  { icon: '🏦', name: 'RiverSSBank', area: 'Finanza', text: 'RiverMoney, Moneyload e servizi finanziari tramite partner autorizzati.', href: '/riverssbank' },
  { icon: '💳', name: 'RiverPay', area: 'Pagamenti', text: 'Orchestrazione dei pagamenti e checkout RiverSpend.', href: '/checkout' },
  { icon: '🛡️', name: 'RiverSpend Shield', area: 'Protezione', text: 'Fiducia, sicurezza acquisti, segnalazioni e assistenza.', href: '/supporto' },
  { icon: '📦', name: 'RiverSpend Box', area: 'Logistica', text: 'Spedizioni, tracciamento e gestione consegne.', href: '/spedizioni' },
  { icon: '💬', name: 'RiverSpaceSignals', area: 'Comunicazione', text: 'Messaggi, gruppi e comunicazione tra persone.', href: '/riverspace-signals?install=1' },
  { icon: '🧠', name: 'RiverSSAI · Nova', area: 'Intelligenza artificiale', text: 'Assistente e strumenti intelligenti dell’ecosistema.', href: '/river-ai' },
  { icon: '🌐', name: 'RiverSpend Social', area: 'Community', text: 'Contenuti, conversazioni e comunità.', href: '/riverspend-social-network' },
  { icon: '🎬', name: 'RiverSpend Streaming', area: 'Intrattenimento', text: 'Video e contenuti digitali.', href: '/servizi/broadcast' },
  { icon: '🎵', name: 'RiverSpend Music', area: 'Musica', text: 'Esperienze e contenuti musicali.', href: '/servizi/music' },
  { icon: '🎡', name: 'RiverSpend Park', area: 'Esperienze', text: 'Attrazioni, giochi e mondi interattivi.', href: '/park' },
  { icon: '🌱', name: 'RiverSpend Ecology', area: 'Sostenibilità', text: 'Iniziative e progetti per un futuro più sostenibile.', href: '/ecology' },
  { icon: '🛡️', name: 'RiverSpend Fortress', area: 'Sicurezza', text: 'Presidi di sicurezza, controllo accessi e resilienza.', href: '/fortress' },
  { icon: '🧭', name: 'RiverSpend Oracle', area: 'Conoscenza', text: 'Informazioni, orientamento e supporto decisionale.', href: '/oracle' },
  { icon: '⭐', name: 'RiverSpend Fidelity', area: 'Fedeltà', text: 'Punti, premi e iniziative promozionali.', href: '/fidelity' },
  { icon: '🧰', name: 'RiverSpend Recovery', area: 'Continuità', text: 'Recupero account e continuità dei servizi.', href: '/recovery' }
];

export default function RSSUniverse() {
  return (
    <>
      <Head>
        <title>RSSUniverse | RiverSpend</title>
        <meta name="description" content="RSSUniverse: il portale dei mondi digitali RiverSpend." />
        <meta name="theme-color" content="#062b45" />
      </Head>
      <main style={{ minHeight: '100vh', color: '#e6fbff', background: 'radial-gradient(circle at 50% 0%,#0e7490 0%,#082f49 42%,#041323 100%)', padding: '28px 16px 56px' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <a href="/" style={{ color: '#a5f3fc', textDecoration: 'none', fontWeight: 700 }}>← RiverSpend</a>
          <header style={{ textAlign: 'center', padding: '48px 0 34px' }}>
            <div style={{ color: '#fbbf24', letterSpacing: 5, fontSize: 12, fontWeight: 900 }}>ONE UNIVERSE · MANY WORLDS</div>
            <div aria-hidden="true" style={{ fontSize: 62, margin: '16px 0 4px' }}>🌌</div>
            <h1 style={{ fontSize: 'clamp(38px,8vw,68px)', lineHeight: 1, margin: '8px 0 16px', fontWeight: 950, letterSpacing: '-2px' }}>RSSUniverse</h1>
            <p style={{ color: '#c5eaf2', maxWidth: 720, margin: '0 auto', lineHeight: 1.7, fontSize: 17 }}>Un solo accesso per esplorare i mondi RiverSpend: commercio, pagamenti, comunicazione, intelligenza artificiale, intrattenimento, servizi e comunità.</p>
            <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 24 }}>
              <a href="/app" style={{ color: '#062b45', background: '#fbbf24', padding: '12px 20px', borderRadius: 999, textDecoration: 'none', fontWeight: 900 }}>Esplora le app</a>
              <a href="/" style={{ color: '#cffafe', border: '1px solid #67e8f9', padding: '12px 20px', borderRadius: 999, textDecoration: 'none', fontWeight: 800 }}>Entra nello Shop</a>
            </div>
          </header>
          <section aria-label="Mondi RiverSpend" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,245px),1fr))', gap: 14 }}>
            {worlds.map((world) => (
              <article key={world.name} style={{ border: '1px solid rgba(103,232,249,.25)', background: 'rgba(5,25,43,.72)', borderRadius: 20, padding: 20, minHeight: 190, display: 'flex', flexDirection: 'column', boxShadow: '0 12px 30px rgba(0,0,0,.18)' }}>
                <div style={{ fontSize: 30 }} aria-hidden="true">{world.icon}</div>
                <div style={{ color: '#fbbf24', fontSize: 11, letterSpacing: 1.5, fontWeight: 900, marginTop: 12 }}>{world.area.toUpperCase()}</div>
                <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 900, margin: '6px 0' }}>{world.name}</h2>
                <p style={{ color: '#c4dce5', fontSize: 13, lineHeight: 1.6, flex: 1, margin: '4px 0 16px' }}>{world.text}</p>
                <a href={world.href} style={{ color: '#67e8f9', fontWeight: 850, textDecoration: 'none' }}>Apri il mondo →</a>
              </article>
            ))}
          </section>
          <footer style={{ textAlign: 'center', color: '#8eb8c5', fontSize: 12, lineHeight: 1.7, marginTop: 34 }}>
            RSSUniverse è il portale di accesso. Ogni servizio mantiene le proprie regole, autorizzazioni e livelli di disponibilità. Le schede non implicano che tutte le funzioni siano già attive.
            <div style={{ color: '#fbbf24', fontWeight: 900, letterSpacing: 2, marginTop: 12 }}>YOUR SHOP • YOUR FLOW</div>
          </footer>
        </div>
      </main>
    </>
  );
}
