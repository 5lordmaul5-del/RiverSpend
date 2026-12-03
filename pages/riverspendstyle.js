import Head from 'next/head';

const collections = [
  { icon: '👗', title: 'Donna', text: 'Abiti, outfit, borse, scarpe e accessori' },
  { icon: '👔', title: 'Uomo', text: 'Abbigliamento, sneakers, scarpe e accessori' },
  { icon: '🧸', title: 'Bambino', text: 'Moda junior, neonati e abbigliamento per ogni stagione' },
  { icon: '💎', title: 'Accessori', text: 'Borse, cinture, gioielli, occhiali e dettagli di stile' },
  { icon: '♻️', title: 'Second hand & vintage', text: 'Dai una nuova vita ai capi e trova pezzi unici' },
  { icon: '🏷️', title: 'Outlet & occasioni', text: 'Promozioni e selezioni moda dei venditori' }
];

export default function RiverSpendStyle() {
  return (
    <>
      <Head>
        <title>RiverSpendStyle | La tua Moda nello Shop</title>
        <meta name="description" content="Scopri RiverSpendStyle: moda donna, uomo, bambino, scarpe, borse e accessori su RiverSpendShop." />
      </Head>
      <main style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#fff7fb 0%,#ffffff 48%,#ecfeff 100%)', color: '#172033', padding: '22px 16px 56px' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>
          <a href="/" style={{ color: '#0e7490', textDecoration: 'none', fontWeight: 800 }}>← Torna a RiverSpendShop</a>
          <header style={{ marginTop: 22, borderRadius: 28, padding: 'clamp(26px,6vw,58px)', color: '#fff', background: 'linear-gradient(120deg,#172554 0%,#831843 58%,#be185d 100%)', boxShadow: '0 20px 55px rgba(131,24,67,.18)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 22 }}>
              <img src="/icons/riverspendstyle.svg" alt="" width="58" height="58" />
              <span style={{ color: '#fde68a', fontWeight: 900, letterSpacing: 2 }}>RIVERSPEND STYLE</span>
            </div>
            <p style={{ color: '#fbcfe8', fontWeight: 800, letterSpacing: 3, margin: '0 0 10px' }}>YOUR STYLE • YOUR FLOW</p>
            <h1 style={{ fontSize: 'clamp(36px,7vw,64px)', lineHeight: 1.02, margin: '0 0 16px', fontWeight: 950 }}>La tua Moda<br />nello Shop</h1>
            <p style={{ maxWidth: 650, color: '#fce7f3', fontSize: 17, lineHeight: 1.65, margin: 0 }}>Il tuo stile trova casa in RiverSpendShop. Esplora, rinnova il guardaroba e metti in rete i capi che non usi più.</p>
            <a href="/#market" style={{ display: 'inline-block', marginTop: 24, background: '#fbbf24', color: '#3b1028', borderRadius: 999, padding: '13px 22px', textDecoration: 'none', fontWeight: 900 }}>Scopri lo Shop →</a>
          </header>
          <section style={{ padding: '38px 0 10px' }}>
            <h2 style={{ fontSize: 29, margin: '0 0 8px', color: '#172554' }}>Trova il tuo stile</h2>
            <p style={{ color: '#64748b', margin: '0 0 20px', lineHeight: 1.6 }}>Selezioni pensate per ogni persona, occasione e stagione.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,250px),1fr))', gap: 15 }}>
              {collections.map((item) => (
                <article key={item.title} style={{ background: '#fff', border: '1px solid #fbcfe8', borderRadius: 20, padding: 22, boxShadow: '0 8px 26px rgba(15,23,42,.05)' }}>
                  <div aria-hidden="true" style={{ fontSize: 34 }}>{item.icon}</div>
                  <h3 style={{ margin: '12px 0 6px', color: '#831843', fontSize: 20 }}>{item.title}</h3>
                  <p style={{ margin: 0, color: '#64748b', lineHeight: 1.55 }}>{item.text}</p>
                </article>
              ))}
            </div>
          </section>
          <section style={{ marginTop: 28, borderRadius: 22, padding: 24, background: '#fdf2f8', border: '1px solid #f9a8d4' }}>
            <h2 style={{ margin: '0 0 10px', color: '#831843' }}>Vendi il tuo stile</h2>
            <p style={{ color: '#475569', lineHeight: 1.65, margin: 0 }}>Privati e negozi potranno proporre capi e accessori attraverso le regole di pubblicazione RiverSpendShop. Le schede prodotto, i filtri moda, le taglie, i brand e la disponibilità saranno collegati al catalogo dello Shop quando i relativi flussi saranno attivi.</p>
          </section>
          <p style={{ color: '#64748b', fontSize: 12, lineHeight: 1.5, marginTop: 20 }}>RiverSpendStyle è la vetrina moda dell’ecosistema. Questa prima pagina presenta le categorie; non simula prodotti, disponibilità o acquisti non ancora collegati al catalogo reale.</p>
        </div>
      </main>
    </>
  );
}
