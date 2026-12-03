import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const KEY = 'riverspend-signals-preferences-v1';
const defaults = {
  appearance: 'system',
  language: 'it',
  messageSounds: true,
  channelAlerts: true,
  callAlerts: true,
  vibration: true,
  mediaAutoplay: false,
  dataSaver: false,
  translationPreview: true,
  localOnlyAI: true
};

const groups = [
  { title: 'Aspetto e chat', icon: '🎨', items: [{ key: 'appearance', label: 'Aspetto', type: 'select', options: [['system','Segui dispositivo'],['light','Chiaro'],['dark','Scuro']] }, { key: 'mediaAutoplay', label: 'Riproduzione automatica dei media', type: 'toggle' }] },
  { title: 'Avvisi e notifiche', icon: '🔔', items: [{ key: 'messageSounds', label: 'Suoni dei messaggi', type: 'toggle' }, { key: 'channelAlerts', label: 'Avvisi dei canali', type: 'toggle' }, { key: 'callAlerts', label: 'Avvisi delle chiamate', type: 'toggle' }, { key: 'vibration', label: 'Vibrazione', type: 'toggle' }] },
  { title: 'Dati e prestazioni', icon: '📦', items: [{ key: 'dataSaver', label: 'Risparmio dati', type: 'toggle' }] },
  { title: 'Lingua e traduzione', icon: '🌐', items: [{ key: 'language', label: 'Lingua preferita', type: 'select', options: [['it','Italiano'],['en','English'],['es','Español'],['fr','Français'],['de','Deutsch']] }, { key: 'translationPreview', label: 'Mostra sempre anteprima traduzione', type: 'toggle' }] },
  { title: 'River AI e privacy', icon: '🧠', items: [{ key: 'localOnlyAI', label: 'Preferisci elaborazione AI locale', type: 'toggle' }] }
];

export default function SignalsSettings() {
  const [prefs, setPrefs] = useState(defaults);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setPrefs({ ...defaults, ...JSON.parse(raw) });
    } catch {}
    setReady(true);
  }, []);

  function update(key, value) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setSaved(true);
    } catch { setSaved(false); }
  }

  return <>
    <Head><title>Impostazioni · RiverSpaceSignals</title><meta name="theme-color" content="#073b4c" /><meta name="description" content="Preferenze personali RiverSpaceSignals" /></Head>
    <main className="min-h-screen bg-[#eaf7f7] px-3 py-5 text-slate-800 md:px-6">
      <div className="mx-auto max-w-2xl">
        <header className="mb-5 flex items-center gap-3 rounded-2xl bg-[#073b4c] p-4 text-white shadow">
          <Link href="/riverspace-signals" aria-label="Torna a Signals" className="rounded-full bg-white/10 px-3 py-2 text-lg">←</Link>
          <div className="min-w-0 flex-1"><h1 className="text-xl font-bold">Impostazioni RiverSpend</h1><p className="text-xs text-teal-100">Preferenze di RiverSpaceSignals</p></div>
          <span aria-hidden="true">⚙️</span>
        </header>
        <div className="mb-4 rounded-xl border border-teal-200 bg-white p-3 text-sm text-slate-600">
          Queste preferenze vengono salvate su questo dispositivo. Le impostazioni che richiedono servizi server o permessi del sistema saranno collegate separatamente: non vengono simulate.
        </div>
        {!ready ? <p className="p-5 text-center">Caricamento preferenze…</p> : groups.map(group => <section key={group.title} className="mb-4 overflow-hidden rounded-2xl bg-white shadow-sm">
          <h2 className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 font-bold text-[#073b4c]"><span className="text-xl">{group.icon}</span>{group.title}</h2>
          <div className="divide-y divide-slate-100">
            {group.items.map(item => <div key={item.key} className="flex min-h-16 items-center gap-4 px-4 py-3">
              <label htmlFor={'pref-' + item.key} className="min-w-0 flex-1 text-sm font-medium">{item.label}</label>
              {item.type === 'toggle' ? <button id={'pref-' + item.key} type="button" role="switch" aria-checked={Boolean(prefs[item.key])} onClick={() => update(item.key, !prefs[item.key])} className={'relative h-7 w-12 shrink-0 rounded-full transition ' + (prefs[item.key] ? 'bg-teal-700' : 'bg-slate-300')}><span className={'absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ' + (prefs[item.key] ? 'left-6' : 'left-1')} /></button> : <select id={'pref-' + item.key} value={prefs[item.key]} onChange={e => update(item.key, e.target.value)} className="max-w-40 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm">{item.options.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>}
            </div>)}
          </div>
        </section>)}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-white p-4 text-xs text-slate-500">
          <span>{saved ? 'Preferenze salvate su questo dispositivo' : 'Le preferenze sono pronte'}</span>
          <button type="button" onClick={() => { setPrefs(defaults); try { localStorage.setItem(KEY, JSON.stringify(defaults)); setSaved(true); } catch { setSaved(false); } }} className="font-semibold text-teal-800 underline">Ripristina predefinite</button>
        </div>
      </div>
    </main>
  </>;
}
