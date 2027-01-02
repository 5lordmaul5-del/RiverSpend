import Head from 'next/head';
import { useEffect, useState } from 'react';

const apps = [
  {
    name: 'RiverSpendShop',
    subtitle: 'Il marketplace',
    description: 'Scopri prodotti, crea la tua rete e metti in vendita i tuoi articoli.',
    logo: '/icons/riverspendshop-app.jpg',
    href: '/',
    color: '#0891b2',
    action: 'Apri RiverSpendShop'
  },
  {
    name: 'RiverSpendGameS',
    subtitle: 'Giochi online · Multiplayer · Download',
    description: 'Entra nel settore giochi RiverSpend: giochi online, sfide tra amici e giochi da scaricare. I pagamenti sono in preparazione e non sono attivi.',
    logo: '/icons/riverspend-games-app.webp',
    href: '/games',
    color: '#d4a017',
    action: 'Apri RiverSpendGameS'
  },
  {
    name: 'RiverSpendStyle',
    subtitle: 'La tua Moda nello Shop',
    description: 'Scopri abbigliamento, scarpe, borse e accessori per donna, uomo e bambino. Una vetrina moda RiverSpend per venditori privati e negozi professionali.',
    logo: '/icons/riverspendstyle.svg',
    href: '/riverspendstyle',
    color: '#be185d',
    action: 'Entra in RiverSpendStyle'
  },
  {
    name: 'RiverSSBank',
    subtitle: 'RiverMoney · River Token · Moneyload',
    description: 'La nuova app finanziaria RiverSpend: due circuiti distinti, registro trasparente, RiverSpendCard in preparazione e programma River Token. Anteprima sandbox.',
    logo: '/icons/riverssbank-app-192.png',
    href: '/riverssbank',
    color: '#0e7490',
    action: 'Apri e installa RiverSSBank'
  },
  {
    name: 'RiverSSMoney',
    subtitle: 'RiverMoney · Portafoglio digitale',
    description: 'Area RiverMoney per consultare i servizi, le ricariche e i movimenti disponibili. I saldi reali richiedono un partner autorizzato; i crediti demo non sono denaro.',
    logo: '/icons/riverssmoney.svg',
    href: '/riverssmoney',
    color: '#b7791f',
    action: 'Apri RiverSSMoney'
  },
  {
    name: 'RiverSSPay',
    subtitle: 'Pagamenti RiverSpend',
    description: 'Esperienza dedicata ai pagamenti e al checkout, collegata all’orchestrazione RiverPay esistente. Nessun doppio circuito di pagamento.',
    logo: '/icons/riversspay.svg',
    href: '/riversspay',
    color: '#0891b2',
    action: 'Apri RiverSSPay'
  },
  {
    name: 'RSSUniverse',
    subtitle: 'Il portale dei mondi RiverSpend',
    description: 'Un unico punto di accesso per esplorare commercio, finanza, comunicazione, intelligenza artificiale, intrattenimento e servizi RiverSpend.',
    logo: '/icons/rssuniverse.svg',
    href: '/rssuniverse',
    color: '#0e7490',
    action: 'Esplora RSSUniverse'
  },
  {
    name: 'ScrollChat by RiverSpend',
    subtitle: 'Video brevi · Storie · Community',
    description: 'Scopri contenuti verticali, condividi momenti e interagisci con la community RiverSpend.',
    logo: '/icons/scrollchat-official.svg?v=20261217',
    href: 'https://scrollchat.riverspend.com/scrollchat',
    color: '#7c3aed',
    action: 'Apri ScrollChat'
  },
  {
    name: 'SpaceSignals',
    subtitle: 'Chat · Messaggi · Comunicazioni',
    description: 'L’app RiverSpend dedicata alle comunicazioni: apri SpaceSignals e aggiungila alla schermata Home del telefono.',
    logo: '/icons/space-signals-official.svg?v=20261217',
    href: 'https://signals.riverspend.com/riverspace-signals',
    color: '#073b4c',
    action: 'Apri e installa SpaceSignals'
  },
  {
    name: 'OceanS by RiverSpend',
    subtitle: 'Ricerca Web · Immagini · AI · Video · Notizie',
    description: 'Esplora il Web e le categorie OceanS. Chiedi a RiverSSAI di comprendere, confrontare e spiegare i risultati.',
    logo: '/icons/rivery-oceans-search.svg',
    href: '/river-search',
    color: '#0b6f83',
    action: 'Apri OceanS'
  },
  { name: 'RiverMap', subtitle: 'Mappe · Luoghi · Navigazione', description: 'Esplora luoghi, organizza percorsi e trova servizi. In preparazione.', logo: '/icons/rivermap.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverPhotos', subtitle: 'Foto · Album · Raccolte', description: 'Organizza e condividi fotografie e album. In preparazione.', logo: '/icons/riverphotos.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverContacts', subtitle: 'Rubrica · Contatti', description: 'Rubrica collegata al profilo RiverSpend. In preparazione.', logo: '/icons/rivercontacts.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverCalendar', subtitle: 'Calendario · Appuntamenti', description: 'Calendario personale, appuntamenti e promemoria. In preparazione.', logo: '/icons/rivercalendar.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverNews', subtitle: 'Notizie · Aggiornamenti', description: 'Notizie e aggiornamenti RiverSpend. In preparazione.', logo: '/icons/rivernews.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverCloud', subtitle: 'Archiviazione · File', description: 'Spazio cloud per documenti e file con controlli di privacy. In preparazione.', logo: '/icons/rivercloud.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverPodcast', subtitle: 'Podcast · Audio', description: 'Ascolta e pubblica contenuti audio. In preparazione.', logo: '/icons/riverpodcast.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverMail', subtitle: 'Posta elettronica', description: 'Servizio email RiverSpend. In preparazione; le caselle non sono ancora attive.', logo: '/icons/rivermail.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  { name: 'RiverSpendShield', subtitle: 'Sicurezza · Protezione', description: 'Centro di protezione e sicurezza RiverSpend. In preparazione.', logo: '/icons/riverspend-shield.svg', href: '#in-preparazione', color: '#0e7490', action: 'In preparazione', status: 'coming' },
  {
    name: 'RiverSSAI 10.0 · Pure Power',
    subtitle: 'Nova e la rete dei 30 specialisti',
    description: 'Nova coordina i tre comandanti RIVER A1B2, RIVER A2C4 e RIVER B2D5 e l’esercito dei 30 specialisti. Apri RiverSSAI e installala sul telefono come app separata. L’accesso resta riservato agli account autorizzati.',
    logo: '/icons/river-ssai.svg?v=20261230',
    href: '/river-ai',
    color: '#087f89',
    action: 'Apri e installa RiverSSAI 10.0'
  },
  {
    name: 'RiverSpendSocialNetwork',
    subtitle: 'Il social network RiverSpend',
    description: 'Condividi post, notizie, video e link; partecipa alla community e alle conversazioni. Le funzioni social di Signals confluiscono qui.',
    logo: '/icons/riverspend-social-rssn.jpg?v=20261229',
    href: '/riverspend-social-network',
    color: '#0f766e',
    action: 'Apri RiverSpend Social'
  },
  {
    name: 'RiverSpend Streaming',
    subtitle: 'Video e contenuti',
    description: 'Accedi all’area dedicata ai contenuti RiverSpend.',
    logo: '/icons/streaming.svg',
    href: '/river-spend-stream',
    color: '#7c3aed',
    action: 'Apri Streaming'
  },
  {
    name: 'RS SoundStudio',
    subtitle: 'Studio audio in sviluppo',
    description: 'Il progetto RiverSpend dedicato a mixer, tracce ed effetti audio. Le funzioni devono essere completate e verificate prima del lancio.',
    logo: '/rssoundstudio-issa-banner.jpg',
    href: '/rs-sound-studio',
    color: '#0e7490',
    action: 'Apri SoundStudio'
  },
  {
    name: 'RiverSpend Music',
    subtitle: 'Musica',
    description: 'Apri l’area musicale RiverSpend.',
    logo: '/icons/music.svg?v=20261229',
    href: '/servizi/music',
    color: '#a21caf',
    action: 'Apri RiverSpend Music'
  },
  {
    name: 'RS PanelControl',
    subtitle: 'Area privata del CEO',
    description: 'Pannello riservato agli account autorizzati. L’accesso richiede autenticazione.',
    logo: '/icons/river-spend-control-pannel.svg?v=20261229',
    href: '/rs-control-center',
    color: '#0f172a',
    action: 'Apri PanelControl'
  },
  {
    name: 'RiverSpend Special Park',
    subtitle: 'Il mondo delle attrazioni',
    description: 'Scopri il parco e le sue attrazioni.',
    logo: '/1000187343.png',
    href: '/park',
    color: '#0891b2',
    action: 'Apri Special Park'
  }
];

export default function RiverSpendApps() {
  const [shopInstallPrompt, setShopInstallPrompt] = useState(null);
  const [shopInstallMessage, setShopInstallMessage] = useState('');
  const [shopInstalled, setShopInstalled] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setShopInstalled(Boolean(standalone));
    const onBeforeInstall = (event) => { event.preventDefault(); setShopInstallPrompt(event); };
    const onInstalled = () => { setShopInstalled(true); setShopInstallPrompt(null); setShopInstallMessage('RiverSpendShop è installata sul dispositivo.'); };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onBeforeInstall); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  async function installRiverSpendShop() {
    if (shopInstalled) return;
    if (!shopInstallPrompt) {
      setShopInstallMessage('Android: apri RiverSpendShop in Chrome, tocca ⋮ e scegli “Installa app” o “Aggiungi a schermata Home”. iPhone: apri in Safari, tocca Condividi e poi “Aggiungi alla schermata Home”.');
      return;
    }
    try {
      await shopInstallPrompt.prompt();
      const choice = await shopInstallPrompt.userChoice;
      setShopInstallMessage(choice?.outcome === 'accepted' ? 'Installazione di RiverSpendShop avviata.' : 'Installazione non avviata. Puoi riprovare.');
    } catch (error) {
      setShopInstallMessage('Installazione non disponibile. Usa il menu del browser per aggiungere RiverSpendShop alla schermata Home.');
    } finally { setShopInstallPrompt(null); }
  }

  return (
    <>
      <Head>
        <title>Scarica le app | RiverSpend</title>
        <meta name="description" content="Apri le app RiverSpend e aggiungile alla schermata Home quando l’installazione è disponibile." />
      </Head>
      <main style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#062b45,#071426)', color: '#fff', padding: '28px 16px 48px' }}>
        <div style={{ maxWidth: 980, margin: '0 auto' }}>
          <a href="/" style={{ color: '#67e8f9', textDecoration: 'none', fontWeight: 700 }}>← Torna a RiverSpend</a>
          <header style={{ textAlign: 'center', padding: '30px 0 24px' }}>
            <div style={{ fontSize: 13, letterSpacing: 4, color: '#fbbf24', fontWeight: 800 }}>YOUR SHOP • YOUR FLOW</div>
            <h1 style={{ fontSize: 'clamp(30px,6vw,48px)', lineHeight: 1.1, margin: '12px 0', fontWeight: 900 }}>Le app RiverSpend</h1>
            <p style={{ color: '#cbd5e1', maxWidth: 650, margin: '0 auto 18px', lineHeight: 1.6 }}>Scegli una delle app RiverSpend. Aprila e usa il menu del browser per aggiungerla alla schermata Home o installarla, quando l’opzione è disponibile.</p>
            <button type="button" onClick={async () => {
              const shareData = { title: 'Le app RiverSpend', text: 'Scopri e apri le app RiverSpend!', url: window.location.origin + '/app' };
              try {
                if (navigator.share) {
                  await navigator.share(shareData);
                } else if (navigator.clipboard && navigator.clipboard.writeText) {
                  await navigator.clipboard.writeText(shareData.url);
                  window.alert('Link copiato! Ora puoi condividerlo.');
                } else {
                  window.prompt('Copia questo link per condividerlo:', shareData.url);
                }
              } catch (error) {
                if (error && error.name !== 'AbortError') window.alert('Non è stato possibile condividere automaticamente. Puoi copiare il link dalla barra del browser: ' + shareData.url);
              }
            }} style={{ display: 'inline-block', border: '1px solid #fbbf24', background: '#fbbf24', color: '#062b45', fontWeight: 850, borderRadius: 999, padding: '12px 22px', cursor: 'pointer', fontSize: 15 }}>
              ↗ Condividi le app RiverSpend
            </button>
          </header>
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,230px),1fr))', gap: 16 }}>
            {apps.map((app) => (
              <article key={app.name} style={{ background: 'rgba(255,255,255,.07)', border: '1px solid rgba(103,232,249,.28)', borderRadius: 22, padding: 22, display: 'flex', flexDirection: 'column', minHeight: 270, boxShadow: '0 12px 32px rgba(0,0,0,.18)' }}>
                <div aria-hidden="true" style={{ width: 88, height: 88, display: 'grid', placeItems: 'center', overflow: 'hidden', borderRadius: 18, background: 'transparent', padding: 0, marginBottom: 16, boxShadow: 'none' }}><img src={app.logo} alt={'Logo ' + app.name} style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 14 }} /></div>
                <h2 style={{ fontSize: 21, fontWeight: 850, margin: '0 0 5px' }}>{app.name}</h2>
                <div style={{ color: '#fbbf24', fontWeight: 700, fontSize: 13, marginBottom: 10 }}>{app.subtitle}</div>
                <p style={{ color: '#cbd5e1', lineHeight: 1.55, fontSize: 14, flexGrow: 1 }}>{app.description}</p>
                {app.status === 'coming' ? <div aria-label="In preparazione" style={{ display: 'block', textAlign: 'center', background: 'rgba(148,163,184,.16)', color: '#cbd5e1', fontWeight: 850, border: '1px solid rgba(148,163,184,.35)', borderRadius: 12, padding: '12px 10px' }}>⏳ {app.action}</div> : <a href={app.href} style={{ display: 'block', textAlign: 'center', background: '#06b6d4', color: '#062b45', fontWeight: 850, borderRadius: 12, padding: '12px 10px', textDecoration: 'none' }}>{app.action} →</a>}
{app.name === 'ScrollChat by RiverSpend' && (
  <div style={{ marginTop: 10 }}>
    <a href="https://scrollchat.riverspend.com/scrollchat" style={{ display: 'block', width: '100%', border: '1px solid #c4b5fd', background: 'rgba(124,58,237,.22)', color: '#ede9fe', fontWeight: 900, borderRadius: 12, padding: '12px 10px', textAlign: 'center', textDecoration: 'none' }}>
      ⬇ Apri ScrollChat per installarla
    </a>
    <p style={{ color: '#c4b5fd', fontSize: 11, lineHeight: 1.45, margin: '7px 0 0' }}>L’installazione si avvia dalla pagina ScrollChat, con il comando dedicato per Android o iPhone.</p>
  </div>
)}
{app.name === 'RiverSpendShop' && (
  <div style={{ marginTop: 10 }}>
    <button type="button" onClick={installRiverSpendShop} disabled={shopInstalled} style={{ width: '100%', border: '1px solid #fbbf24', background: shopInstalled ? 'rgba(34,197,94,.18)' : '#fbbf24', color: shopInstalled ? '#bbf7d0' : '#062b45', fontWeight: 900, borderRadius: 12, padding: '12px 10px', cursor: shopInstalled ? 'default' : 'pointer' }}>
      {shopInstalled ? '✓ RiverSpendShop installata' : '⬇ Installa RiverSpendShop'}
    </button>
    {shopInstallMessage && <p role="status" aria-live="polite" style={{ color: '#fde68a', fontSize: 12, lineHeight: 1.5, margin: '8px 0 0' }}>{shopInstallMessage}</p>}
  </div>
)}
              </article>
            ))}
          </section>
          <section aria-labelledby="rs-friends-title" style={{ marginTop: 28, padding: '24px 18px', borderRadius: 24, background: 'linear-gradient(135deg,rgba(6,182,212,.18),rgba(251,191,36,.10))', border: '1px solid rgba(251,191,36,.45)' }}>
            <div style={{ textAlign: 'center', maxWidth: 720, margin: '0 auto 20px' }}>
              <div style={{ color: '#fbbf24', fontWeight: 900, letterSpacing: 2, fontSize: 12 }}>RIVERSPEND FRIENDS</div>
              <h2 id="rs-friends-title" style={{ fontSize: 'clamp(24px,5vw,34px)', margin: '8px 0', fontWeight: 900 }}>Condividi, invita, colleziona premi</h2>
              <p style={{ color: '#dbeafe', lineHeight: 1.6, margin: 0 }}>Invita amici a scoprire RiverSpend. Stiamo preparando un portafoglio personale per raccogliere codici premio, bonus e Gift Card.</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,190px),1fr))', gap: 12, marginBottom: 18 }}>
              {[
                { icon: '👥', title: 'RS Friends', body: 'Invita amici e gruppi a scoprire RiverSpend. Le iniziative potranno assegnare codici premio quando il programma sarà attivo.' },
                { icon: '🛍️', title: 'RS Shop', body: 'Partecipa alle iniziative promozionali dello shop e scopri le opportunità di ottenere codici e bonus.' },
                { icon: '💰', title: 'RS Seller', body: 'Promozioni dedicate ai nuovi venditori privati che aprono la vetrina e pubblicano prodotti idonei.' },
                { icon: '🎉', title: 'RS Special', body: 'Campagne speciali, ricorrenze e iniziative stagionali RiverSpend con possibili codici premio.' }
              ].map((item) => (
                <article key={item.title} style={{ background: 'rgba(3,15,30,.55)', border: '1px solid rgba(251,191,36,.32)', borderRadius: 16, padding: 16 }}>
                  <div aria-hidden="true" style={{ fontSize: 28, marginBottom: 8 }}>{item.icon}</div>
                  <h3 style={{ fontSize: 18, margin: '0 0 8px', color: '#fbbf24' }}>{item.title}</h3>
                  <p style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.55, margin: 0 }}>{item.body}</p>
                </article>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,190px),1fr))', gap: 12 }}>
              {[
                { icon: '🎟️', title: 'I miei codici RS Lottery', body: 'Codici univoci associati al profilo, quando la campagna sarà attiva e regolamentata.' },
                { icon: '🛍️', title: 'I miei bonus RiverSpend', body: 'Un riepilogo dei bonus shopping assegnati secondo le condizioni delle promozioni.' },
                { icon: '🎁', title: 'Le mie Gift Card', body: 'Uno spazio per visualizzare Gift Card RiverSpend e gli eventuali premi Park disponibili.' },
                { icon: '📢', title: 'Credito RS Spons', body: 'Credito promozionale per dare più visibilità agli annunci, se assegnato e attivato.' }
              ].map((item) => (
                <article key={item.title} style={{ background: 'rgba(3,15,30,.55)', border: '1px solid rgba(103,232,249,.22)', borderRadius: 16, padding: 16 }}>
                  <div aria-hidden="true" style={{ fontSize: 28, marginBottom: 8 }}>{item.icon}</div>
                  <h3 style={{ fontSize: 16, margin: '0 0 8px', color: '#fbbf24' }}>{item.title}</h3>
                  <p style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.55, margin: 0 }}>{item.body}</p>
                </article>
              ))}
            </div>
            <div style={{ textAlign: 'center', marginTop: 20, marginBottom: 16 }}>
              <a href="/portafoglio-premi" style={{ display: 'inline-block', border: '1px solid #67e8f9', background: 'rgba(6,182,212,.14)', color: '#a5f3fc', fontWeight: 900, borderRadius: 999, padding: '12px 20px', textDecoration: 'none' }}>
                🎁 Apri il mio portafoglio premi
              </a>
            </div>
            <div style={{ textAlign: 'center', marginTop: 20 }}>
              <button type="button" onClick={async () => {
                const shareData = { title: 'RiverSpend Friends', text: 'Scopri RiverSpend e le future iniziative per la community!', url: window.location.origin + '/app' };
                try {
                  if (navigator.share) await navigator.share(shareData);
                  else if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(shareData.url);
                    window.alert('Link copiato! Ora puoi condividerlo con i tuoi amici.');
                  } else window.prompt('Copia questo link per condividerlo:', shareData.url);
                } catch (error) {
                  if (error && error.name !== 'AbortError') window.alert('Puoi condividere questo link: ' + shareData.url);
                }
              }} style={{ border: 0, background: '#fbbf24', color: '#062b45', fontWeight: 900, borderRadius: 999, padding: '13px 22px', cursor: 'pointer', fontSize: 15 }}>
                ↗ Condividi e invita un amico
              </button>
              <p style={{ color: '#fcd34d', fontSize: 12, lineHeight: 1.5, maxWidth: 680, margin: '12px auto 0' }}>Nota: il portafoglio premi è una presentazione del servizio in preparazione. Bonus, codici e Gift Card non sono ancora attivi; saranno assegnati solo dopo l’attivazione del sistema e la pubblicazione delle condizioni ufficiali.</p>
            </div>
          </section>
          <aside style={{ marginTop: 24, padding: 18, borderRadius: 16, background: 'rgba(6,182,212,.10)', border: '1px solid rgba(103,232,249,.22)', color: '#dbeafe', lineHeight: 1.65, fontSize: 14 }}>
            <strong style={{ color: '#67e8f9' }}>Come installare</strong><br />
            <strong>Android:</strong> apri l’app in Chrome, tocca ⋮ e scegli “Installa app” oppure “Aggiungi a schermata Home”.<br />
            <strong>iPhone:</strong> apri la pagina in Safari, tocca Condividi e scegli “Aggiungi alla schermata Home”.<br />
            <span style={{ color: '#fcd34d' }}>Nota:</span> l’opzione d’installazione dipende dal browser e dalla configurazione dell’app. PanelControl è riservato e richiede un account autorizzato.
          </aside>
        </div>
      </main>
    </>
  );
}
