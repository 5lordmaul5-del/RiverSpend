import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import '../styles/globals.css';
import CookieConsent from '../components/CookieConsent';
import AnalyticsTracker from '../components/AnalyticsTracker';

const APP_MANIFESTS = [
  { match: '/scrollchat', href: '/manifest-scrollchat.json', color: '#090d24' },
  { match: '/electronics', href: '/manifest-electronics.json', color: '#10131b' },
  { match: '/river-ai', href: '/river-ai.webmanifest', color: '#06172b' },
  { match: '/servizi/sound-studio-live', href: '/manifest-soundstudioissa.json', color: '#7e22ce' },
  { match: '/servizi/music', href: '/manifest-music.json', color: '#7e22ce' },
  { match: '/river-spend-stream', href: '/manifest-streaming.json', color: '#7c3aed' },
  { match: '/park', href: '/manifest-park.json', color: '#0891b2' },
  { match: '/rs-control-center', href: '/manifest-panelcontrol.json', color: '#0f172a' },
  { match: '/riverssbank', href: '/manifest-riverssbank.json', color: '#063b4a' },
  { match: '/riverspace-signals', href: '/manifest-signals.json?v=20261209-gold-static', color: '#073b4c' },
];

export default function App({ Component, pageProps }) {
  const updatePendingRef = useRef(false);
  const updateReloadingRef = useRef(false);
  const router = useRouter();
  const selectedApp = APP_MANIFESTS.find((app) => router.pathname === app.match || router.pathname.startsWith(app.match + '/'));
  const manifestHref = selectedApp ? selectedApp.href : '/manifest-shop.json?v=5';
  const themeColor = selectedApp ? selectedApp.color : '#06b6d4';

  useEffect(() => {
    let disposed = false;
    let registrationCleanup = null;
    let updateCheckInterval = null;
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
        const onOnline = () => checkForUpdate(registration);
        window.addEventListener('online', onOnline);
        updateCheckInterval = window.setInterval(() => {
          if (document.visibilityState === 'visible') checkForUpdate(registration);
        }, 10 * 60 * 1000);
        const onVisible = () => {
          if (document.visibilityState === 'visible') checkForUpdate(registration);
        };
        document.addEventListener('visibilitychange', onVisible);
        router.events.on('routeChangeComplete', reloadWhenSafe);
        registrationCleanup = () => {
          document.removeEventListener('visibilitychange', onVisible);
          window.removeEventListener('online', onOnline);
          if (updateCheckInterval) window.clearInterval(updateCheckInterval);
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
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </Head>
      <Component {...pageProps} />
      <AnalyticsTracker />
      <CookieConsent />
    </>
  );
}
