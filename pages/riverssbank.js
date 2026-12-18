import Link from 'next/link';
import FinancialAppShell from '../components/FinancialAppShell';

const modules = [
  ['💶', 'RiverMoney', 'Circuito euro e servizi collegati tramite partner autorizzati.', '/riverssmoney', 'Apri Money'],
  ['💳', 'RiverSSPay', 'Checkout, pagamenti, rimborsi e conferme tramite RiverPay.', '/riversspay', 'Apri Pay'],
  ['🎁', 'RiverSpend Gift Card', 'Codici regalo e credito spendibile nello Shop, da attivare dopo verifica del flusso.', '/gift-card', 'Vai alle Gift Card'],
  ['🪪', 'RiverSpendCard', 'Carta prepagata in progettazione con un eventuale emittente autorizzato.', null, 'In preparazione'],
  ['🛡️', 'RiverSpend Guardian', 'Protezione dell'identità, dispositivi autorizzati e sessioni.', null, 'In progettazione'],
  ['🧾', 'Registro attività', 'Vista unificata delle operazioni confermate dai sistemi collegati.', '/riverssmoney', 'Apri registro']
];

export default function RiverSSBankApp() {
  return <FinancialAppShell title="RiverSSBank" icon="🏦" eyebrow="Il centro finanziario RiverSpend" description="La porta d'accesso ai servizi finanziari dell'ecosistema: RiverMoney, RiverSSPay, Gift Card e i futuri servizi RiverSpend. Un'unica esperienza, con circuiti e registri distinti.">
    <section className="grid gap-3 sm:grid-cols-2">
      <article className="rounded-2xl border border-cyan-300/25 bg-cyan-950/35 p-5">
        <div className="text-xs font-black uppercase tracking-widest text-cyan-200">Circuito pagamenti</div>
        <h2 className="mt-2 text-xl font-black">RiverMoney</h2>
        <p className="mt-2 text-sm leading-6 text-slate-200">Pagamenti in euro attraverso provider e istituti autorizzati. Questa app non custodisce depositi né crea saldi monetari autonomi.</p>
        <Link href="/riverssmoney" className="mt-4 inline-flex rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-black text-[#062b45]">Apri RiverSSMoney →</Link>
      </article>
      <article className="rounded-2xl border border-amber-300/25 bg-amber-950/20 p-5">
        <div className="text-xs font-black uppercase tracking-widest text-amber-200">Circuito vantaggi</div>
        <h2 className="mt-2 text-xl font-black">River Token · RT</h2>
        <p className="mt-2 text-sm leading-6 text-slate-200">La natura del token è ancora da definire. Nessuna emissione, vendita o conversione in denaro è attiva.</p>
        <span className="mt-4 inline-flex rounded-xl border border-amber-200/30 px-4 py-2.5 text-sm font-bold text-amber-100">Analisi normativa in corso</span>
      </article>
    </section>
    <section>
      <div className="mb-3 flex items-end justify-between gap-3"><div><div className="text-xs font-black uppercase tracking-widest text-cyan-300">Ecosistema connesso</div><h2 className="mt-1 text-2xl font-black">I servizi RiverSpend</h2></div><span className="text-xs text-slate-400">3 app coordinate</span></div>
      <div className="grid gap-3 sm:grid-cols-2">
        {modules.map(([icon,name,body,href,action]) => <article key={name} className="rounded-2xl border border-white/10 bg-white/[.05] p-4">
          <div className="flex items-center gap-3"><span className="text-2xl">{icon}</span><h3 className="font-black">{name}</h3></div>
          <p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
          {href ? <Link href={href} className="mt-3 inline-flex text-sm font-black text-cyan-200 underline underline-offset-4">{action} →</Link> : <span className="mt-3 inline-flex text-xs font-bold text-amber-200">{action}</span>}
        </article>)}
      </div>
    </section>
    <aside className="rounded-2xl border border-amber-200/25 bg-amber-950/20 p-4 text-sm leading-6 text-amber-50"><strong>Trasparenza:</strong> RiverSSBank è un'interfaccia in sviluppo, non una banca autorizzata. Non accetta depositi, non custodisce fondi e non emette carte. Le funzioni reali saranno attivate soltanto dopo le verifiche legali, tecniche e con gli operatori autorizzati.</aside>
  </FinancialAppShell>;
}
