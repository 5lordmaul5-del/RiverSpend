import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const FEATURES = [
  ['RiverMoney', 'Pagamenti in euro tramite PSP e istituti autorizzati, con conferma server-side'],
  ['River Token · RT', 'Programma digitale RiverSpend: nella prima fase solo punti promozionali non acquistabili e senza valore monetario'],
  ['Moneyload', 'Area personale prevista per consultare movimenti, vantaggi e strumenti abilitati'],
  ['RiverSpendCard', 'Progetto di carta fisica con codice di attivazione univoco, da realizzare con un emittente autorizzato'],
  ['RiverPay Bridge', 'Collegamento con checkout, pagamenti verificati, rimborsi e regolamenti dei venditori'],
  ['RiverSSAI Sentinel', 'Controlli antifrode e anomalie in sola lettura, senza poteri autonomi sui fondi']
];

export default function RiverSSBankApp() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installMessage, setInstallMessage] = useState('');
  const [demoTokens, setDemoTokens] = useState(0);
  const [demoEvents, setDemoEvents] = useState([]);
  const [ledger, setLedger] = useState(null);
  const [ledgerStatus, setLedgerStatus] = useState('In attesa della sessione RiverSpend.');

  useEffect(() => {
    const capture = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const installed = () => { setInstallPrompt(null); setInstallMessage('RiverSSBank aggiunta al dispositivo.'); };
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) {
      setInstallMessage('Android: apri questa pagina in Chrome, tocca ⋮ e scegli “Installa app” o “Aggiungi a schermata Home”. iPhone: apri in Safari, tocca Condividi e poi “Aggiungi alla schermata Home”.');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallMessage(choice?.outcome === 'accepted' ? 'Installazione avviata.' : 'Installazione non avviata. Puoi riprovare dal menu del browser.');
    } catch {
      setInstallMessage('Installazione non disponibile in questo browser. Usa il menu del browser per aggiungerla alla schermata Home.');
    } finally { setInstallPrompt(null); }
  }

  useEffect(() => {
    let alive = true;
    async function refresh(token) {
      try {
        const response = await fetch('/api/riverbank/overview', { headers: { Authorization: 'Bearer ' + token } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Registro RiverBank non disponibile.');
        if (alive) { setLedger(data); setLedgerStatus('Registro contabile collegato in sola lettura.'); }
      } catch (error) {
        if (alive) setLedgerStatus(error.message);
      }
    }
    supabase.auth.getSession().then(({ data }) => {
      if (alive && data?.session?.access_token) refresh(data.session.access_token);
      else if (alive) setLedgerStatus('Accedi con la sessione RiverSpend per consultare il registro.');
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      if (session?.access_token) refresh(session.access_token);
      else { setLedger(null); setLedgerStatus('Sessione non presente.'); }
    });
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  function addDemoTokens() {
    const next = demoTokens + 10;
    setDemoTokens(next);
    setDemoEvents((events) => [{ id: events.length + 1, amount: 10, label: 'Emissione dimostrativa locale', balance: next }, ...events].slice(0, 5));
  }

  return (
    <>
      <Head>
        <title>RiverSSBank · RiverSpend</title>
        <meta name="description" content="RiverSSBank: RiverMoney, River Token, Moneyload e RiverSpendCard. Anteprima applicazione RiverSpend." />
        <link rel="manifest" href="/manifest-riverssbank.json" />
        <meta name="theme-color" content="#063b4a" />
      </Head>
      <main className="min-h-screen bg-gradient-to-b from-slate-950 via-cyan-950 to-slate-950 px-4 py-6 text-white sm:py-10">
        <div className="mx-auto max-w-5xl">
          <Link href="/app" className="text-sm font-bold text-cyan-200 hover:text-white">← Torna alle app RiverSpend</Link>
          <header className="mt-7 overflow-hidden rounded-[2rem] border border-cyan-300/30 bg-gradient-to-br from-cyan-950 via-slate-900 to-amber-950/60 p-6 shadow-2xl sm:p-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-black uppercase tracking-[.28em] text-amber-300">YOUR SHOP • YOUR FLOW</span>
              <span className="rounded-full border border-amber-300/50 bg-amber-300/10 px-3 py-1 text-xs font-extrabold text-amber-200">APP IN PREPARAZIONE</span>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-5">
              <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-3xl border border-amber-300/50 bg-cyan-400/10 shadow-xl"><img src="/icons/riverssbank-app-192.png" alt="Icona RiverSSBank" className="h-full w-full object-cover" /></div>
              <div>
                <h1 className="text-4xl font-black tracking-tight sm:text-5xl">RiverSSBank</h1>
                <p className="mt-2 text-lg font-bold text-amber-200">La finanza dell’ecosistema RiverSpend</p>
              </div>
            </div>
            <p className="mt-6 max-w-3xl leading-7 text-cyan-50">Due circuiti coordinati: RiverMoney per i pagamenti in euro attraverso partner autorizzati e River Token per il programma digitale RiverSpend. Un’unica esperienza, registri separati e regole verificabili.</p>
            <button type="button" onClick={installApp} className="mt-6 rounded-xl bg-amber-300 px-5 py-3 font-black text-slate-950 shadow-lg hover:bg-amber-200">⬇ Installa RiverSSBank</button>
            {installMessage && <p role="status" aria-live="polite" className="mt-3 max-w-2xl text-sm text-amber-100">{installMessage}</p>}
          </header>

          <section className="mt-6 grid gap-4 md:grid-cols-2">
            <article className="rounded-3xl border border-cyan-300/40 bg-cyan-950/60 p-5 sm:p-7">
              <div className="text-xs font-black uppercase tracking-[.2em] text-cyan-200">Circuito 01</div>
              <h2 className="mt-2 text-2xl font-black">RiverMoney</h2>
              <p className="mt-3 leading-6 text-slate-200">Il circuito euro: checkout RiverPay, conferme di pagamento, rimborsi, regolamenti e pagamenti ai venditori. Il denaro reale resta presso gli intermediari autorizzati e non viene custodito da questa app.</p>
              <div className="mt-5 rounded-xl border border-cyan-200/30 bg-slate-950/50 p-4 text-sm font-bold text-cyan-100">PAGAMENTI REALI · PARTNER AUTORIZZATI · NON ATTIVO IN QUESTA APP</div>
            </article>
            <article className="rounded-3xl border border-amber-300/40 bg-amber-950/30 p-5 sm:p-7">
              <div className="text-xs font-black uppercase tracking-[.2em] text-amber-200">Circuito 02</div>
              <h2 className="mt-2 text-2xl font-black">River Token · RT</h2>
              <p className="mt-3 leading-6 text-slate-200">Il circuito dei vantaggi RiverSpend. Prima fase progettata come punti promozionali non acquistabili, non trasferibili, non convertibili in denaro e senza mercato di scambio. Ogni futura utilità sarà definita da regole pubbliche.</p>
              <div className="mt-5 rounded-xl border border-amber-200/30 bg-slate-950/50 p-4 text-sm font-bold text-amber-100">PROGRAMMA TOKEN · EMISSIONE REALE NON ABILITATA</div>
            </article>
          </section>

          <section className="mt-6 rounded-3xl border border-cyan-300/30 bg-slate-900/80 p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><div className="text-xs font-black uppercase tracking-[.2em] text-cyan-200">RiverBank · Registro</div><h2 className="mt-2 text-2xl font-black">Contabilità RiverSpend</h2></div>
              <span className="rounded-full border border-cyan-300/30 px-3 py-1 text-xs font-bold text-cyan-100">Sola lettura</span>
            </div>
            <p role="status" aria-live="polite" className="mt-3 text-sm text-cyan-100">{ledgerStatus}</p>
            {ledger ? <>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-800 p-4"><div className="text-xs text-slate-300">Scritture registrate</div><div className="mt-1 text-2xl font-black">{ledger.journal_count ?? 0}</div></div>
                <div className="rounded-xl bg-slate-800 p-4"><div className="text-xs text-slate-300">Righe contabili</div><div className="mt-1 text-2xl font-black">{ledger.entry_count ?? 0}</div></div>
                <div className="rounded-xl bg-slate-800 p-4"><div className="text-xs text-slate-300">Conti attivi</div><div className="mt-1 text-2xl font-black">{ledger.accounts?.length ?? 0}</div></div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">{(ledger.accounts || []).map((account) => <article key={account.code} className="rounded-xl border border-cyan-100/15 bg-slate-950/60 p-3"><div className="font-bold text-cyan-100">{account.name}</div><div className="mt-1 text-xs text-slate-400">{account.code} · {account.type}</div><div className="mt-2 text-lg font-black tabular-nums">{Number(account.balance || 0).toFixed(2)} {account.currency}</div></article>)}</div>
              <p className="mt-4 text-xs leading-5 text-amber-100">{ledger.note}</p>
            </> : <p className="mt-2 text-sm leading-6 text-slate-300">Quando la migrazione RiverFinance sarà applicata, qui vedrai il registro contabile verificato. Nessun saldo viene inventato.</p>}
            <Link href="/riversspay" className="mt-5 inline-block rounded-xl bg-cyan-300 px-4 py-3 font-black text-slate-950">Apri RiverPay →</Link>
          </section>

          <section className="mt-6 rounded-3xl border border-amber-300/30 bg-slate-900/80 p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black uppercase tracking-[.2em] text-amber-300">Area dimostrativa isolata</div>
                <h2 className="mt-2 text-2xl font-black">River Token Demo</h2>
              </div>
              <div className="rounded-2xl border border-amber-300/40 bg-amber-300/10 px-4 py-3 text-right">
                <div className="text-xs font-bold text-amber-100">Saldo dimostrativo</div>
                <div className="text-3xl font-black tabular-nums text-amber-300">{demoTokens} RT</div>
              </div>
            </div>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300">Questa prova aggiunge unità fittizie soltanto alla schermata corrente. Non crea un conto, non scrive nel database, non attribuisce valore, non consente acquisti o trasferimenti e si azzera ricaricando la pagina.</p>
            <button type="button" onClick={addDemoTokens} className="mt-4 rounded-xl border border-amber-300 bg-amber-300 px-5 py-3 font-black text-slate-950 hover:bg-amber-200">Genera 10 RT dimostrativi</button>
            <h3 className="mt-6 font-bold">Registro dimostrativo</h3>
            {demoEvents.length === 0 ? <p className="mt-2 text-sm text-slate-400">Nessuna operazione di prova.</p> : <ul className="mt-3 space-y-2">{demoEvents.map((event) => <li key={event.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-slate-800 p-3 text-sm"><span>{event.label}</span><strong className="text-amber-300">+{event.amount} RT · saldo {event.balance}</strong></li>)}</ul>}
          </section>

          <section className="mt-6 grid gap-4 md:grid-cols-2">
            <Link href="/riverssmoney" className="rounded-2xl border border-amber-300/35 bg-amber-950/25 p-5 transition hover:bg-amber-950/40">
              <span className="text-xs font-black uppercase tracking-[.2em] text-amber-200">App collegata</span>
              <h2 className="mt-2 text-xl font-black">🪙 RiverSSMoney</h2>
              <p className="mt-2 text-sm leading-6 text-slate-200">RiverMoney, ricariche e portafoglio dei servizi RiverSpend.</p>
              <span className="mt-3 inline-block font-bold text-amber-200">Apri RiverSSMoney →</span>
            </Link>
            <Link href="/riversspay" className="rounded-2xl border border-cyan-300/35 bg-cyan-950/25 p-5 transition hover:bg-cyan-950/40">
              <span className="text-xs font-black uppercase tracking-[.2em] text-cyan-200">App collegata</span>
              <h2 className="mt-2 text-xl font-black">⌁ RiverSSPay</h2>
              <p className="mt-2 text-sm leading-6 text-slate-200">Pagamenti e checkout coordinati dal motore RiverPay esistente.</p>
              <span className="mt-3 inline-block font-bold text-cyan-200">Apri RiverSSPay →</span>
            </Link>
          </section>

          <section className="mt-6">
            <h2 className="text-2xl font-black">I moduli della banca</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(([name, description]) => <article key={name} className="rounded-2xl border border-cyan-300/20 bg-white/5 p-4"><h3 className="font-black text-cyan-100">{name}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{description}</p></article>)}
            </div>
          </section>

          <section className="mt-6 rounded-2xl border border-rose-300/30 bg-rose-950/30 p-5 text-sm leading-6 text-rose-50">
            <strong>Trasparenza e tutela.</strong> RiverSSBank è in fase di sviluppo e non è una banca né un istituto di moneta elettronica. Non accetta depositi, non custodisce fondi, non emette moneta elettronica o carte e non effettua trasferimenti. Prima di attivare token con valore, rimborsabili, trasferibili, acquistabili o spendibili come denaro serviranno analisi legale e fiscale in Italia/UE, partner autorizzati, procedure KYC/AML ove applicabili, tutela dei fondi, sicurezza e approvazione esplicita.
          </section>
          <footer className="mt-8 flex flex-wrap gap-4 border-t border-cyan-100/15 pt-5 text-sm"><Link href="/gift-card" className="text-cyan-200 underline">RiverSpend Gift Card</Link><Link href="/servizi/pay" className="text-cyan-200 underline">RiverPay</Link><Link href="/" className="text-cyan-200 underline">RiverSpendShop</Link></footer>
        </div>
      </main>
    </>
  );
}
