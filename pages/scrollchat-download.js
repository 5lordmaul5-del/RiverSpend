import Head from 'next/head';
import { useEffect, useState } from 'react';

export default function ScrollChatDownload() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setInstalled(Boolean(standalone));
    const onPrompt = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); setMessage('ScrollChat è stata installata sul dispositivo.'); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (installed) return;
    if (!installPrompt) {
      setMessage('Su Android: apri questa pagina in Chrome, tocca ⋮ e scegli “Installa app” oppure “Aggiungi a schermata Home”. Se l’opzione non compare, apri prima ScrollChat e riprova.');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setMessage(choice?.outcome === 'accepted' ? 'Installazione avviata. Segui la conferma sul telefono.' : 'Installazione non avviata. Puoi riprovare quando vuoi.');
    } catch (_) {
      setMessage('Apri il menu ⋮ di Chrome e scegli “Installa app” o “Aggiungi a schermata Home”.');
    } finally {
      setInstallPrompt(null);
    }
  }

  return (
    <>
      <Head>
        <title>Scarica ScrollChat | RiverSpendShop</title>
        <meta name="description" content="Installa ScrollChat, l’app social indipendente di RiverSpend." />
        <meta name="theme-color" content="#050505" />
        <link rel="manifest" href="/manifest-scrollchat.json" />
        <link rel="icon" href="/icons/scrollchat-gold.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icons/scrollchat-gold.svg" />
      </Head>
      <main style={{ minHeight: '100vh', background: 'radial-gradient(ellipse at top,#2b2108 0%,#090909 45%,#000 100%)', color: '#fff', padding: '28px 18px 56px' }}>
        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <a href="/app" style={{ color: '#f7d56b', textDecoration: 'none', fontWeight: 750 }}>← Torna alle app RiverSpendShop</a>
          <section style={{ textAlign: 'center', padding: '42px 12px 30px' }}>
            <img src="/icons/scrollchat-gold.svg" alt="Logo ScrollChat" style={{ width: 176, height: 176, objectFit: 'contain', margin: '0 auto 22px', filter: 'drop-shadow(0 0 24px rgba(255,190,20,.35))' }} />
            <div style={{ color: '#f4c84a', fontSize: 12, fontWeight: 900, letterSpacing: 4 }}>YOUR SOCIAL FLOW</div>
            <h1 style={{ fontSize: 'clamp(34px,8vw,54px)', lineHeight: 1.05, margin: '12px 0', fontWeight: 950 }}>ScrollChat</h1>
            <p style={{ color: '#dedede', fontSize: 17, lineHeight: 1.65, maxWidth: 560, margin: '0 auto 26px' }}>Il tuo spazio social indipendente: Reel, Storie, video, community e messaggi privati. Separato dagli strumenti professionali di SpaceSignals.</p>
            <button type="button" onClick={install} disabled={installed} style={{ width: '100%', maxWidth: 360, border: '1px solid #ffe18a', borderRadius: 16, padding: '16px 22px', background: installed ? '#174b2b' : 'linear-gradient(135deg,#fff0a6,#e7a900)', color: installed ? '#d5ffe2' : '#171000', fontWeight: 950, fontSize: 17, cursor: installed ? 'default' : 'pointer', boxShadow: '0 8px 30px rgba(238,177,20,.22)' }}>
              {installed ? '✓ ScrollChat installata' : '⬇ Installa ScrollChat'}
            </button>
            {message && <p role="status" aria-live="polite" style={{ margin: '16px auto 0', maxWidth: 540, color: '#ffe6a1', lineHeight: 1.6, fontSize: 14 }}>{message}</p>}
            <div style={{ marginTop: 18 }}>
              <a href="/scrollchat" style={{ color: '#f7d56b', fontWeight: 800 }}>Oppure apri ScrollChat nel browser →</a>
            </div>
          </section>
          <section style={{ border: '1px solid rgba(255,215,100,.28)', borderRadius: 22, padding: 22, background: 'rgba(255,255,255,.045)' }}>
            <h2 style={{ color: '#f7d56b', fontSize: 20, margin: '0 0 14px' }}>Come installarla su Android</h2>
            <ol style={{ color: '#e5e5e5', lineHeight: 1.9, paddingLeft: 22, margin: 0 }}>
              <li>Apri questa pagina con Google Chrome.</li>
              <li>Tocca il pulsante “Installa ScrollChat”. Se non compare la richiesta, apri il menu ⋮ di Chrome.</li>
              <li>Scegli “Installa app” oppure “Aggiungi a schermata Home”.</li>
              <li>Troverai l’icona dorata di ScrollChat tra le app del telefono.</li>
            </ol>
            <p style={{ color: '#aaa', fontSize: 12, lineHeight: 1.6, margin: '16px 0 0' }}>Questa versione è un’app web installabile (PWA), non ancora un file APK autonomo. La versione Android APK verrà pubblicata qui dopo la creazione e il collaudo del pacchetto.</p>
          </section>
        </div>
      </main>
    </>
  );
}
