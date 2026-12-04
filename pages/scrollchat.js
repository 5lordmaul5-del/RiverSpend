import Head from 'next/head';
import Link from 'next/link';
import { useRef, useState } from 'react';

export default function ScrollChat() {
  const [tab, setTab] = useState('per-te');
  const [preview, setPreview] = useState('');
  const [fileName, setFileName] = useState('');
  const fileRef = useRef(null);

  function chooseMedia(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) return;
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setFileName(file.name);
  }

  return (
    <>
      <Head>
        <title>ScrollChat by RiverSpend</title>
        <meta name="description" content="Video brevi, storie e community RiverSpend." />
        <meta name="theme-color" content="#090d24" />
      </Head>
      <main className="min-h-screen bg-[#090d24] text-white">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#090d24]/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <Link href="/riverspace-signals" className="text-sm font-semibold text-cyan-200">← SpaceSignals</Link>
            <div className="text-center">
              <div className="text-lg font-black tracking-tight">ScrollChat</div>
              <div className="text-[10px] font-bold uppercase tracking-[.22em] text-violet-300">by RiverSpend</div>
            </div>
            <Link href="/app" className="text-sm font-semibold text-amber-200">App RiverSpend</Link>
          </div>
        </header>
        <section className="mx-auto max-w-3xl px-4 pb-24 pt-5">
          <div className="overflow-hidden rounded-3xl border border-violet-300/20 bg-gradient-to-br from-violet-950 via-[#172554] to-cyan-950 p-5 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[.24em] text-cyan-200">Il tuo spazio social</div>
            <h1 className="mt-2 text-3xl font-black sm:text-4xl">Scorri. Condividi. Connettiti.</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-200">Video verticali, foto e storie in un nuovo spazio della community RiverSpend, collegato al tuo account SpaceSignals.</p>
            <button onClick={() => fileRef.current?.click()} className="mt-5 rounded-full bg-white px-5 py-3 text-sm font-extrabold text-violet-950">＋ Crea un contenuto</button>
            <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={chooseMedia} />
          </div>
          <nav aria-label="Sezioni ScrollChat" className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/5 p-1">
            {[['per-te','✨ Per te'],['seguiti','👥 Seguiti'],['storie','⭕ Storie']].map(([key,label]) =>
              <button key={key} onClick={() => setTab(key)} className={`rounded-xl px-2 py-3 text-sm font-bold ${tab===key?'bg-violet-600 text-white':'text-slate-300'}`}>{label}</button>
            )}
          </nav>
          {preview && <section className="mt-5 rounded-2xl border border-violet-300/30 bg-white/5 p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><strong className="text-sm">Anteprima contenuto</strong><button onClick={() => { URL.revokeObjectURL(preview); setPreview(''); setFileName(''); }} className="text-sm text-rose-200">Rimuovi</button></div>
            {preview && fileName.match(/\.(mp4|webm|mov|m4v)$/i) ? <video src={preview} controls className="max-h-[55vh] w-full rounded-xl bg-black" /> : <img src={preview} alt="Anteprima del contenuto" className="max-h-[55vh] w-full rounded-xl object-contain" />}
            <p className="mt-2 text-xs text-amber-200">Anteprima locale: la pubblicazione nel feed sarà attivata con il servizio di caricamento e moderazione.</p>
          </section>}
          <section className="mt-5 rounded-3xl border border-white/10 bg-white/[.04] p-6 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-violet-500/20 text-3xl">🎬</div>
            <h2 className="mt-4 text-xl font-extrabold">{tab==='per-te'?'Il feed sta prendendo forma':tab==='seguiti'?'I contenuti delle persone che segui':'Le tue storie'}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-300">Questa è la prima versione integrata dell’area ScrollChat. Il feed condiviso, i profili, i commenti, i seguiti e le storie 24 ore richiedono ancora il collegamento al database e ai controlli di sicurezza.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs font-semibold text-slate-300">
              <span className="rounded-full bg-white/10 px-3 py-2">Video verticali</span><span className="rounded-full bg-white/10 px-3 py-2">Foto e storie</span><span className="rounded-full bg-white/10 px-3 py-2">Community</span>
            </div>
          </section>
          <footer className="mt-6 text-center text-xs text-slate-500">ScrollChat by RiverSpend · Collegato a SpaceSignals</footer>
        </section>
      </main>
    </>
  );
}
