import Head from 'next/head';
import { RIVERSPEND_EMOJI, RIVERSPEND_EMOJI_VERSION, RiverSpendSticker } from '../components/SignalsRiverSpendStickers';

export default function RiverSpendEmojiPage() {
  return <>
    <Head><title>RiverSpendEmoji · YOUR SHOP • YOUR FLOW</title><meta name="description" content="La collezione originale RiverSpendEmoji per ScrollChat e SpaceSignals." /></Head>
    <main className="min-h-screen bg-gradient-to-b from-[#dffaff] via-[#b9eff8] to-[#eafcff] px-4 py-8 text-[#07384b]">
      <div className="mx-auto max-w-4xl">
        <a href="/" className="text-sm font-bold text-[#08718a]">← RiverSpendShop</a>
        <header className="mt-5 rounded-3xl border border-white/80 bg-white/70 p-6 shadow-xl backdrop-blur">
          <p className="text-xs font-black uppercase tracking-[.22em] text-[#08718a]">YOUR SHOP • YOUR FLOW</p>
          <h1 className="mt-2 text-4xl font-black">🌊 RiverSpendEmoji</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#24566a]">Faccine e sticker con identità RiverSpend, pensati per le nostre app. La collezione condivisa è disponibile nel compositore di ScrollChat e nel selettore sticker di SpaceSignals.</p>
          <div className="mt-4 flex flex-wrap gap-2"><span className="rounded-full bg-[#d5f5fb] px-3 py-1 text-xs font-bold">Versione {RIVERSPEND_EMOJI_VERSION}</span><span className="rounded-full bg-[#fff0c2] px-3 py-1 text-xs font-bold">Catalogo condiviso</span></div>
        </header>
        <section className="mt-6 rounded-3xl border border-white/80 bg-white/75 p-5 shadow-lg">
          <h2 className="text-xl font-extrabold">La collezione RiverSpendEmoji</h2>
          <p className="mt-1 text-sm text-[#426678]">100 simboli per fiume, emozioni, energia, community e servizi RiverSpend.</p>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">{RIVERSPEND_EMOJI.map((item) => <div key={item.id} className="flex flex-col items-center rounded-2xl border border-cyan-100 bg-white p-3 text-center"><span className="text-3xl">{item.glyph}</span><span className="mt-1 text-[11px] font-bold">{item.label}</span></div>)}</div>
        </section>
        <section className="mt-5 rounded-2xl border border-cyan-200 bg-white/70 p-4 text-sm leading-6"><h2 className="font-extrabold">Aggiornamenti</h2><p>Il catalogo è condiviso dal codice delle app: quando pubblichiamo una nuova versione aggiornata di ScrollChat o SpaceSignals, le nuove emoji entrano nel selettore dell’app. Il pacchetto ZIP autonomo e l’aggiornamento separato con pulsante Scarica non sono ancora disponibili: non mostriamo un download finto.</p></section>
        <footer className="mt-6 text-center text-xs text-[#426678]">RiverSpendEmoji · Una creazione RiverSpend</footer>
      </div>
    </main>
  </>;
}
