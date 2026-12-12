import Head from 'next/head';

export default function SpaceSignalsUpdate() {
  return (
    <>
      <Head>
        <title>SpaceSignals in aggiornamento | RiverSpend</title>
        <meta name="description" content="SpaceSignals sta passando alla nuova versione RiverSpend." />
        <meta name="theme-color" content="#061426" />
      </Head>
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, color: '#e6f7ff', background: 'radial-gradient(circle at 50% 0%, #123c5c, #061426 68%)', fontFamily: 'system-ui, sans-serif' }}>
        <section style={{ width: '100%', maxWidth: 520, textAlign: 'center', padding: 28, border: '1px solid rgba(103,232,249,.3)', borderRadius: 24, background: 'rgba(7,25,43,.86)', boxShadow: '0 20px 70px rgba(0,0,0,.3)' }}>
          <div style={{ fontSize: 54, marginBottom: 12 }} aria-hidden="true">✦</div>
          <p style={{ color: '#fbbf24', fontSize: 12, fontWeight: 900, letterSpacing: 3 }}>RIVERSPEND · SPACE SIGNALS</p>
          <h1 style={{ fontSize: 30, lineHeight: 1.15, margin: '12px 0', fontWeight: 900 }}>Stiamo aggiornando SpaceSignals</h1>
          <p style={{ color: '#c6d9e8', lineHeight: 1.7 }}>La vecchia versione è stata disattivata per evitare accessi alla schermata non aggiornata. La nuova versione è in fase di collegamento e verifica.</p>
          <a href="/" style={{ display: 'inline-block', marginTop: 16, padding: '12px 22px', borderRadius: 12, color: '#062b45', background: '#67e8f9', textDecoration: 'none', fontWeight: 900 }}>Torna a RiverSpendShop</a>
        </section>
      </main>
    </>
  );
}
