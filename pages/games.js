import Head from "next/head";
import Link from "next/link";

const items = [
  { title: "Carte multiplayer", description: "Scopa online con un amico, tavolo privato tramite invito e fiches esclusivamente virtuali.", status: "PRIMA MODALITÀ MULTIPLAYER", icon: "🃏", href: "/games/carte" },
  { title: "Altri giochi di carte", description: "Briscola, Rubamazzetto, Poker e Solitario: saranno aggiunti progressivamente.", status: "IN PREPARAZIONE", icon: "♠️" },
  { title: "Scacchi & Dama", description: "Sfide online, partite tra amici e inviti multiplayer.", status: "PROSSIMAMENTE", icon: "♟️" },
  { title: "Giochi da scaricare", description: "Raccolta di giochi compatibili con Android e iPhone.", status: "CATALOGO IN PREPARAZIONE", icon: "📲" },
];

export default function RiverSpendGames() {
  return (
    <>
      <Head>
        <title>RiverSpendGames | Games RiverSpend</title>
        <meta name="description" content="RiverSpendGames: giochi online, multiplayer e giochi da scaricare." />
      </Head>
      <main className="min-h-screen bg-slate-950 px-4 py-8 text-white sm:px-6">
        <div className="mx-auto max-w-5xl">
          <a href="/" className="inline-flex rounded-full border border-cyan-400/40 px-4 py-2 text-sm font-bold text-cyan-200 hover:bg-cyan-400/10">← Torna a RiverSpend</a>
          <header className="mt-8 overflow-hidden rounded-3xl border border-amber-400/50 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950 p-6 shadow-2xl sm:p-10">
            <div className="text-xs font-black uppercase tracking-[.25em] text-cyan-300">Nuovo settore RiverSpend</div>
            <h1 className="mt-3 text-4xl font-black tracking-tight text-amber-300 sm:text-6xl">RiverSpendGames</h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-slate-200 sm:text-lg">Il mondo dei giochi RiverSpend: gioca online, sfida gli amici e scopri nuovi giochi.</p>
            <div className="mt-6 inline-flex rounded-xl border border-amber-300/50 bg-amber-300/10 px-4 py-2 text-sm font-bold text-amber-200">🎮 GAMES · ONLINE · MULTIPLAYER</div>
          </header>
          <section className="mt-8 grid gap-4 sm:grid-cols-2" aria-label="Sezioni RiverSpendGames">
            {items.map((item) => {
              const content = <><div className="text-4xl" aria-hidden="true">{item.icon}</div><h2 className="mt-4 text-xl font-extrabold text-white">{item.title}</h2><p className="mt-2 min-h-16 text-sm leading-6 text-slate-300">{item.description}</p><span className="mt-4 inline-flex rounded-lg bg-amber-300/10 px-3 py-2 text-[11px] font-black tracking-wide text-amber-200">{item.status}</span>{item.href && <span className="mt-4 block rounded-xl bg-amber-300 px-4 py-3 text-center text-sm font-black text-slate-950">APRI IL TAVOLO →</span>}</>;
              return item.href ? <Link key={item.title} href={item.href} className="rounded-2xl border border-amber-300/50 bg-slate-900 p-5 shadow-lg transition hover:border-amber-200">{content}</Link> : <article key={item.title} className="rounded-2xl border border-cyan-400/30 bg-slate-900 p-5 shadow-lg">{content}</article>;
            })}
          </section>
          <section className="mt-6 rounded-2xl border border-emerald-400/30 bg-slate-900/80 p-5">
            <h2 className="text-lg font-extrabold text-emerald-200">Fiches virtuali per il collaudo</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">All'inizio si gioca soltanto con crediti finti, senza valore economico: niente depositi, pagamenti, premi in denaro o prelievi. Le regole e il multiplayer saranno verificati prima di estendere il catalogo.</p>
            <span className="mt-3 inline-flex rounded-lg border border-amber-300/40 px-3 py-2 text-xs font-bold text-amber-200">DENARO REALE — NON ATTIVO</span>
          </section>
        </div>
      </main>
    </>
  );
}
