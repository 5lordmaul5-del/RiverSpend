import Head from "next/head";

const items = [
  { title: "Giochi online", description: "Accedi ai giochi direttamente dal sito RiverSpend.", status: "IN PREPARAZIONE", icon: "🎮" },
  { title: "Scacchi & Dama", description: "Sfide online, partite tra amici e inviti multiplayer.", status: "ANTEPRIMA IN PREPARAZIONE", icon: "♟️" },
  { title: "Giochi da scaricare", description: "Raccolta di giochi compatibili con Android e iPhone.", status: "CATALOGO IN PREPARAZIONE", icon: "📲" },
];

export default function RiverSpendGames() {
  return (
    <>
      <Head>
        <title>RiverSpendGameS | Games RiverSpend</title>
        <meta name="description" content="RiverSpendGameS: giochi online, multiplayer e giochi da scaricare." />
      </Head>
      <main className="min-h-screen bg-slate-950 px-4 py-8 text-white sm:px-6">
        <div className="mx-auto max-w-5xl">
          <a href="/" className="inline-flex rounded-full border border-cyan-400/40 px-4 py-2 text-sm font-bold text-cyan-200 hover:bg-cyan-400/10">← Torna a RiverSpend</a>
          <header className="mt-8 overflow-hidden rounded-3xl border border-amber-400/50 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950 p-6 shadow-2xl sm:p-10">
            <div className="text-xs font-black uppercase tracking-[.25em] text-cyan-300">Nuovo settore RiverSpend</div>
            <h1 className="mt-3 text-4xl font-black tracking-tight text-amber-300 sm:text-6xl">RiverSpendGameS</h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-slate-200 sm:text-lg">Il mondo dei giochi RiverSpend: gioca online, sfida gli amici e scopri i giochi da scaricare.</p>
            <div className="mt-6 inline-flex rounded-xl border border-amber-300/50 bg-amber-300/10 px-4 py-2 text-sm font-bold text-amber-200">🎮 GAMES · ONLINE · DOWNLOAD</div>
          </header>
          <section className="mt-8 rounded-2xl border border-amber-400/40 bg-slate-900 p-5 shadow-xl" aria-label="Gioco Taekwondo">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-black uppercase tracking-widest text-cyan-300">Gioco disponibile</div>
                <h2 className="mt-2 text-2xl font-black text-amber-300">🥋 Taekwondo: la sfida sul tatami</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">Combattimento 3D contro la CPU, round, mosse, allenamento, poomsae e avversari internazionali.</p>
              </div>
              <a href="/games/taekwondo.html" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-amber-300 px-6 py-3 text-sm font-black text-slate-950 shadow-lg hover:bg-amber-200">GIOCA ORA →</a>
            </div>
          </section>
          <section className="mt-8 grid gap-4 md:grid-cols-3" aria-label="Sezioni RiverSpendGameS">
            {items.map((item) => (
              <article key={item.title} className="rounded-2xl border border-cyan-400/30 bg-slate-900 p-5 shadow-lg">
                <div className="text-4xl" aria-hidden="true">{item.icon}</div>
                <h2 className="mt-4 text-xl font-extrabold text-white">{item.title}</h2>
                <p className="mt-2 min-h-16 text-sm leading-6 text-slate-300">{item.description}</p>
                <span className="mt-4 inline-flex rounded-lg bg-amber-300/10 px-3 py-2 text-[11px] font-black tracking-wide text-amber-200">{item.status}</span>
              </article>
            ))}
          </section>
          <section className="mt-6 rounded-2xl border border-amber-400/30 bg-slate-900/80 p-5">
            <h2 className="text-lg font-extrabold text-amber-200">Acquisti e pagamenti</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">La sezione è predisposta per giochi e contenuti a pagamento. I pagamenti non sono attivi: saranno abilitati solo dopo l’integrazione e i relativi collaudi.</p>
            <span className="mt-3 inline-flex rounded-lg border border-amber-300/40 px-3 py-2 text-xs font-bold text-amber-200">PAGAMENTI — PROSSIMAMENTE</span>
          </section>
        </div>
      </main>
    </>
  );
}
