import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import '../styles/globals.css';
import CookieConsent from '../components/CookieConsent';
import AnalyticsTracker from '../components/AnalyticsTracker';

const APP_MANIFESTS = [
  { match: '/river-cloud', href: '/manifest-river-cloud.json', color: '#071b35' },
  { match: '/river-ai', href: '/river-ai.webmanifest', color: '#06172b' },
  { match: '/servizi/sound-studio-live', href: '/manifest-soundstudioissa.json', color: '#7e22ce' },
  { match: '/servizi/music', href: '/manifest-music.json', color: '#7e22ce' },
  { match: '/river-spend-stream', href: '/manifest-streaming.json', color: '#7c3aed' },
  { match: '/river-video', href: '/manifest-river-video.json', color: '#0f172a' },
  { match: '/park', href: '/manifest-park.json', color: '#0891b2' },
  { match: '/rs-control-center', href: '/manifest-panelcontrol.json', color: '#0f172a' },
  { match: '/riverspace-signals', href: '/manifest-signals.json', color: '#073b4c' },
];

export default function App({ Component, pageProps }) {
  const [pwaUpdateReady, setPwaUpdateReady] = useState(false);
  const reloadAfterUpdate = useRef(false);
  const router = useRouter();
  const selectedApp = APP_MANIFESTS.find((app) => router.pathname === app.match || router.pathname.startsWith(app.match + '/'));
  const manifestHref = selectedApp ? selectedApp.href : '/manifest-shop.json?v=5';
  const themeColor = selectedApp ? selectedApp.color : '#06b6d4';

  useEffect(() => {
    let reloadAfterUpdate = false;
    // Capture Chrome's install event at the app shell, before route-specific pages mount.
    const captureInstall = (event) => {
      event.preventDefault();
      window.__riverspendInstallPrompt = event;
      window.dispatchEvent(new Event('riverspend:install-ready'));
    };
    window.addEventListener('beforeinstallprompt', captureInstall);
    // Keep the existing notification service worker active and make the site install-friendly.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => {
        console.warn('RiverSpend service worker registration failed:', error);
      });
    }
    return () => window.removeEventListener('beforeinstallprompt', captureInstall);
  }, []);

  return (
    <>
      <Head>
        <link rel="manifest" href={manifestHref} />
        <meta name="theme-color" content={themeColor} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </Head>
      {pwaUpdateReady && router.pathname.startsWith('/riverspace-signals') && <div role="status" style={{position:'fixed',bottom:16,left:12,right:12,zIndex:9999,maxWidth:520,margin:'0 auto',padding:14,borderRadius:16,background:'#073b4c',color:'#fff',boxShadow:'0 8px 24px rgba(0,0,0,.25)',display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}><span style={{fontSize:14,fontWeight:600}}>Nuova versione Signals disponibile</span><button type="button" onClick={() => { const registrationPromise=navigator.serviceWorker.getRegistration('/'); registrationPromise.then(registration=>{ if(registration?.waiting){reloadAfterUpdate.current=true;registration.waiting.postMessage({type:'RS_PWA_SKIP_WAITING'});} else window.location.reload(); }); }} style={{background:'#fff',color:'#073b4c',border:0,borderRadius:999,padding:'9px 14px',fontWeight:800}}>Aggiorna</button></div>}
      <Component {...pageProps} />
      <AnalyticsTracker />
      <CookieConsent />
    </>
  );
}
