import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import '../styles/globals.css';
import CookieConsent from '../components/CookieConsent';
import AnalyticsTracker from '../components/AnalyticsTracker';

const APP_MANIFESTS = [
  { match: '/scrollchat', href: '/manifest-scrollchat.json?v=20261217', color: '#090d24', name: 'ScrollChat' },
  { match: '/electronics', href: '/manifest-electronics.json', color: '#10131b', name: 'RiverSpend Electronics' },
  { match: '/river-ai', href: '/river-ai.webmanifest', color: '#06172b', name: 'RiverSSAI' },
  { match: '/servizi/sound-studio-live', href: '/manifest-soundstudioissa.json', color: '#7e22ce', name: 'ISSA Sound Studio' },
  { match: '/servizi/music', href: '/manifest-music.json', color: '#7e22ce', name: 'RiverSpend Music' },
  { match: '/river-spend-stream', href: '/manifest-streaming.json', color: '#7c3aed', name: 'RiverSpend Stream' },
  { match: '/park', href: '/manifest-park.json', color: '#0891b2', name: 'RiverSpend Park' },
  { match: '/rs-control-center', href: '/manifest-panelcontrol.json', color: '#0f172a', name: 'RSPC' },
  { match: '/riverssbank', href: '/manifest-riverssbank.json', color: '#063b4a', name: 'RiverSSBank' },
  { match: '/riverspace-signals', href: '/manifest-signals.json?v=20261231', color: '#073b4c', name: 'SpaceSignals' },
];

export default function App({ Component, pageProps }) {
  const updatePendingRef = useRef(false);
  const updateReloadingRef = useRef(false);
  const router = useRouter();
  const selectedApp = APP_MANIFESTS.find((app) => router.pathname === app.match || router.pathname.startsWith(app.match + '/'));
  const manifestHref = selectedApp ? selectedApp.href : '/manifest-shop.json?v=8';
  const themeColor = selectedApp ? selectedApp.color : '#052b3a';
  const appName = selectedApp ? selectedApp.name : 'RiverSpendShop';
  const [showShopSplash, setShowShopSplash] = useState(!selectedApp);
  const [splashFading, setSplashFading] = useState(false);
  const [showSignalsSplash, setShowSignalsSplash] = useState(() => selectedApp?.name === 'SpaceSignals');
  const [signalsSplashFading, setSignalsSplashFading] = useState(false);

  useEffect(() => {
    if (selectedApp?.name !== 'SpaceSignals') {
      setShowSignalsSplash(false);
      setSignalsSplashFading(false);
      return undefined;
    }
    setShowSignalsSplash(true);
    setSignalsSplashFading(false);
    const fadeTimer = setTimeout(() => setSignalsSplashFading(true), 1050);
    const hideTimer = setTimeout(() => setShowSignalsSplash(false), 1380);
    return () => { clearTimeout(fadeTimer); clearTimeout(hideTimer); };
  }, [selectedApp?.name]);

  // Schermata di apertura RiverSpendShop: solo scritta animata, senza logo RSS.
  // Solo primo avvio della sessione: mai su prodotto, chiusura, avanti/indietro
  // o altra navigazione interna, anche quando il telefono ricarica la pagina.
  useEffect(() => {
    if (selectedApp) { setShowShopSplash(false); return undefined; }
    let alreadySeen = document.documentElement.classList.contains('rs-shop-splash-seen');
    const firstLaunch = document.documentElement.classList.contains('rs-shop-splash-first');
    if (!firstLaunch) {
      try {
        alreadySeen = alreadySeen || window.sessionStorage.getItem('rs-shop-splash-seen-v1') === '1';
        if (!alreadySeen) window.sessionStorage.setItem('rs-shop-splash-seen-v1', '1');
      } catch {}
    }
    if (alreadySeen && !firstLaunch) { setShowShopSplash(false); return undefined; }
    const fadeTimer = setTimeout(() => setSplashFading(true), 800);
    const hideTimer = setTimeout(() => setShowShopSplash(false), 1080);
    return () => { clearTimeout(fadeTimer); clearTimeout(hideTimer); };
    // Solo al primo avvio della sessione.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let disposed = false;
    let registrationCleanup = null;
    let activeRegistration = null;
    const captureInstall = (event) => {
      event.preventDefault();
      window.__riverspendInstallPrompt = event;
      window.dispatchEvent(new Event('riverspend:install-ready'));
    };
    const reloadWhenSafe = () => {
      if (!updatePendingRef.current || updateReloadingRef.current) return;
      const isSignals = window.location.pathname.startsWith('/riverspace-signals');
      const signalsCanReload = !isSignals || (typeof window.__rsSignalsCanReload === 'function' && window.__rsSignalsCanReload());
      if (!signalsCanReload) return;
      updateReloadingRef.current = true;
      window.location.reload();
    };
    const onControllerChange = () => {
      if (!updatePendingRef.current) return;
      reloadWhenSafe();
    };
    const onSignalsSafe = () => reloadWhenSafe();
    const checkForUpdate = async (registration) => {
      try {
        await registration.update();
      } catch (error) {
        console.warn('RiverSpend PWA update check failed:', error);
      }
    };
    const announceOrApplyForOtherApps = (registration) => {
      if (!registration.waiting || !navigator.serviceWorker.controller) return;
      if (window.location.pathname.startsWith('/riverspace-signals')) {
        window.__riverspendPwaUpdateAvailable = true;
        window.dispatchEvent(new Event('riverspend:pwa-update-available'));
        return;
      }
      registration.waiting.postMessage({ type: 'RS_PWA_SKIP_WAITING' });
      updatePendingRef.current = true;
    };
    window.addEventListener('beforeinstallprompt', captureInstall);
    window.addEventListener('riversignals:safe-to-update', onSignalsSafe);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((registration) => {
        if (disposed) return;
        activeRegistration = registration;
        window.__riverspendApplyPwaUpdate = () => {
          if (!activeRegistration?.waiting || !navigator.serviceWorker.controller) return false;
          const isSignals = window.location.pathname.startsWith('/riverspace-signals');
          if (isSignals && !(typeof window.__rsSignalsCanReload === 'function' && window.__rsSignalsCanReload())) return false;
          updatePendingRef.current = true;
          activeRegistration.waiting.postMessage({ type: 'RS_PWA_SKIP_WAITING' });
          return true;
        };
        announceOrApplyForOtherApps(registration);
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              announceOrApplyForOtherApps(registration);
            }
          });
        });
        checkForUpdate(registration);
        const onVisible = () => {
          if (document.visibilityState === 'visible') checkForUpdate(registration);
        };
        document.addEventListener('visibilitychange', onVisible);
        router.events.on('routeChangeComplete', reloadWhenSafe);
        registrationCleanup = () => {
          document.removeEventListener('visibilitychange', onVisible);
          router.events.off('routeChangeComplete', reloadWhenSafe);
        };
      }).catch((error) => console.warn('RiverSpend service worker registration failed:', error));
    }
    return () => {
      disposed = true;
      registrationCleanup?.();
      window.removeEventListener('beforeinstallprompt', captureInstall);
      window.removeEventListener('riversignals:safe-to-update', onSignalsSafe);
      if (window.__riverspendApplyPwaUpdate) delete window.__riverspendApplyPwaUpdate;
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, [router]);


  return (
    <>
      <Head>
        <link rel="manifest" href={manifestHref} />
        <meta name="theme-color" content={themeColor} />
        <meta name="application-name" content={appName} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content={appName} />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        {!selectedApp && <link rel="icon" type="image/svg+xml" href="/icons/riverspendshop-logo.svg?v=8" />}
        {!selectedApp && <link rel="apple-touch-icon" href="/icons/riverspendshop-logo.svg?v=8" />}
        {!selectedApp && (
          <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('rs-shop-splash-seen-v1')==='1'){document.documentElement.classList.add('rs-shop-splash-seen')}else{sessionStorage.setItem('rs-shop-splash-seen-v1','1');document.documentElement.classList.add('rs-shop-splash-first')}}catch(e){}" }} />
        )}
        {!selectedApp && (
          <style>{`
            html, body { background: #052b3a; }
            .rs-shop-splash { display: none; }
            html.rs-shop-splash-seen .rs-shop-splash { display: none !important; }
            html.rs-shop-splash-seen .rs-shop-content-pending { visibility: visible !important; }
            @media (display-mode: standalone) {
              .rs-shop-splash { display: flex; }
              .rs-shop-content-pending { visibility: hidden; }
            }
            @media (prefers-reduced-motion: reduce) {
              .rs-shop-splash { transition: none !important; }
            }
          `}</style>
        )}
      </Head>
      {showSignalsSplash && (
        <div
          className="rs-signals-launch-splash"
          aria-hidden="true"
          style={{
            position: 'fixed', inset: 0, zIndex: 10000, display: 'flex',
            alignItems: 'center', justifyContent: 'center', flexDirection: 'column',
            background: '#071a25', opacity: signalsSplashFading ? 0 : 1,
            transition: 'opacity 0.32s ease', pointerEvents: 'none',
          }}
        >
          <img
            src="/icons/space-signals-official.svg?v=20261217"
            alt="SpaceSignals"
            style={{ width: 'min(78vw, 390px)', height: 'auto', objectFit: 'contain' }}
          />
        </div>
      )}
      {showShopSplash && (
        <div
          className="rs-shop-splash"
          aria-hidden="true"
          style={{
            position: 'fixed', inset: 0, zIndex: 9999, background: '#052b3a',
            flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18,
            opacity: splashFading ? 0 : 1, transition: 'opacity 0.28s ease', pointerEvents: 'none',
          }}
        >
          <div className="rs-shop-wordmark" style={{ fontSize: 'clamp(34px, 10vw, 54px)', fontWeight: 800, letterSpacing: 0.4, fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '0 16px' }}>
            RiverSpendShop
          </div>
        </div>
      )}
      <div className={!selectedApp && showShopSplash ? 'rs-shop-content-pending' : undefined}>
        <Component {...pageProps} />
        <AnalyticsTracker />
        <CookieConsent />
      </div>
    </>
  );
}
