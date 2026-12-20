import Head from 'next/head';
import { useState } from 'react';

const MODES = [
  { id: 'web', label: 'Web', icon: '🌐', suffix: '&ia=web', hint: 'Cerca siti, pagine e informazioni' },
  { id: 'images', label: 'Immagini', icon: '🖼️', suffix: '&iax=images&ia=images', hint: 'Cerca immagini sul web' },
  { id: 'videos', label: 'Video', icon: '🎬', suffix: '&ia=videos', hint: 'Cerca video' },
  { id: 'news', label: 'Notizie', icon: '📰', suffix: '&iar=news&ia=news', hint: 'Cerca notizie e attualità' },
  { id: 'maps', label: 'Mappe', icon: '🗺️', suffix: '&ia=maps', hint: 'Cerca luoghi e attività' }
];

export default function MultiVerSS() {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('web');
  const [error, setError] = useState('');
  const selected = MODES.find((item) => item.id === mode) || MODES[0];

  function search(event) {
    event.preventDefault();
    const value = query.trim();
    if (!value) {
      setError('Scrivi cosa vuoi cercare.');
      return;
    }
    setError('');
    const url = 'https://duckduckgo.com/?q=' + encodeURIComponent(value) + selected.suffix;
    window.location.assign(url);
  }

  return (
    <>
      <Head>
        <title>MultiVerSS — Un universo, infinite possibilità</title>
        <meta name="description" content="MultiVerSS, il portale di ricerca e scoperta dell'ecosistema RiverSpend." />
        <meta name="theme-color" content="#071827" />
        <link rel="manifest" href="/manifest-multiverss.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="MultiVerSS" />
      </Head>
      <main className="min-h-screen overflow-hidden bg-[#071827] px-4 pb-12 pt-5 text-white">
        <div className="mx-auto flex min-h-[92vh] w-full max-w-5xl flex-col">
          <nav className="flex items-center justify-between">
            <a href="/" className="text-sm font-bold text-cyan-200 hover:text-white">← RiverSpend</a>
            <span className="rounded-full border border-cyan-300/30 px-3 py-1 text-[10px] font-black tracking-[.2em] text-cyan-100">RIVERSPEND UNIVERSE</span>
          </nav>
          <header className="mx-auto mt-14 w-full max-w-3xl text-center sm:mt-20">
            <div className="relative mx-auto mb-5 grid h-24 w-24 place-items-center rounded-[2rem] border border-cyan-200/30 bg-gradient-to-br from-cyan-300/20 via-blue-500/20 to-violet-500/30 text-5xl shadow-[0_0_70px_rgba(34,211,238,.18)]">🌌</div>
            <p className="text-xs font-black tracking-[.32em] text-cyan-300">ONE UNIVERSE · INFINITE POSSIBILITIES</p>
            <h1 className="mt-3 text-5xl font-black tracking-[-.06em] sm:text-7xl">MultiVer<span className="text-cyan-300">SS</span></h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-slate-300 sm:text-base">Un solo punto di partenza per esplorare il web, scoprire contenuti e accedere ai mondi RiverSpend.</p>
          </header>

          <section className="mx-auto mt-9 w-full max-w-3xl" aria-label="Ricerca MultiVerSS">
            <div className="flex flex-wrap justify-center gap-2">
              {MODES.map((item) => (
                <button key={item.id} type="button" onClick={() => { setMode(item.id); setError(''); }}
                  aria-pressed={mode === item.id}
                  className={`rounded-full border px-4 py-2 text-sm font-bold transition ${mode === item.id ? 'border-cyan-300 bg-cyan-300 text-slate-950' : 'border-slate-600 bg-slate-900/70 text-slate-200 hover:border-cyan-300'}`}>
                  <span className="mr-1.5">{item.icon}</span>{item.label}
                </button>
              ))}
            </div>
            <form onSubmit={search} className="mt-4 rounded-2xl border border-cyan-200/30 bg-white p-2 shadow-[0_15px_60px_rgba(0,0,0,.25)]">
              <div className="flex items-center gap-2">
                <span className="pl-3 text-xl text-slate-500" aria-hidden="true">⌕</span>
                <input value={query} onChange={(event) => { setQuery(event.target.value); setError(''); }}
                  aria-label="Cosa vuoi cercare?" placeholder="Cosa vuoi scoprire oggi?"
                  className="min-w-0 flex-1 bg-transparent px-1 py-3 text-base text-slate-900 outline-none placeholder:text-slate-400" />
                <button type="submit" className="rounded-xl bg-[#087e95] px-5 py-3 text-sm font-black text-white hover:bg-[#066579]">CERCA</button>
              </div>
            </form>
            <div className="mt-2 min-h-6 text-center text-xs text-slate-400" role="status">{error || selected.hint}</div>
            <p className="mt-3 text-center text-[11px] leading-5 text-slate-500">La ricerca web iniziale utilizza DuckDuckGo come fonte esterna. MultiVerSS presenta l'accesso e l'esperienza RiverSpend; non possiede ancora un indice autonomo di Internet.</p>
          </section>

          <section className="mx-auto mt-12 grid w-full max-w-3xl gap-3 sm:grid-cols-2" aria-label="Altri mondi RiverSpend">
            <a href="/river-ai" className="group rounded-2xl border border-cyan-300/20 bg-slate-900/70 p-5 transition hover:border-cyan-300/70">
              <div className="text-2xl">🧠</div><h2 className="mt-2 font-extrabold">Chiedi a NOVA</h2>
              <p className="mt-1 text-sm leading-6 text-slate-400">Apri l'assistente RiverSSAI per domande e supporto intelligente.</p>
              <span className="mt-3 inline-block text-xs font-bold text-cyan-300">APRI NOVA →</span>
            </a>
            <a href="/rssuniverse" className="group rounded-2xl border border-cyan-300/20 bg-slate-900/70 p-5 transition hover:border-cyan-300/70">
              <div className="text-2xl">✨</div><h2 className="mt-2 font-extrabold">Mondi RiverSpend</h2>
              <p className="mt-1 text-sm leading-6 text-slate-400">Esplora le applicazioni e i servizi dell'ecosistema.</p>
              <span className="mt-3 inline-block text-xs font-bold text-cyan-300">ESPLORA →</span>
            </a>
          </section>
          <footer className="mt-auto pt-12 text-center text-[11px] text-slate-500">MultiVerSS · Un universo, infinite possibilità <span className="mx-1 text-cyan-500">•</span> YOUR SHOP · YOUR FLOW</footer>
        </div>
      </main>
    </>
  );
}
