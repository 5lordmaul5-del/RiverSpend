import Link from 'next/link';
import FinancialAppShell from '../components/FinancialAppShell';

const features = [
  ['🎁', 'Gift Card RiverSpend', 'Riscatto di codici regalo e consultazione del credito Shop quando il servizio sarà attivato.', '/gift-card'],
  ['📥', 'Ricariche', 'Richieste di ricarica attraverso metodi e provider effettivamente disponibili.', null],
  ['📊', 'Movimenti', 'Storico delle operazioni confermate dai sistemi di pagamento collegati.', null],
  ['🪙', 'River Token', 'Programma promozionale da definire: nessun valore monetario attribuito in questa fase.', null]
];

export default function RiverSSMoney() {
  return <FinancialAppShell title="RiverSSMoney" icon="🪙" eyebrow="Il portafoglio RiverSpend" description="Un'area ordinata per Gift Card, ricariche, vantaggi e movimenti. I saldi in euro saranno mostrati soltanto quando forniti e confermati da un operatore autorizzato.">
    <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-950/60 to-[#0b2b43] p-5">
      <div className="text-xs font-black uppercase tracking-widest text-cyan-200">Area personale</div>
      <h2 className="mt-2 text-2xl font-black">Il tuo portafoglio</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">Qui troverai le Gift Card associate al tuo account e i movimenti disponibili. Non mostriamo un saldo fittizio: nessun credito demo viene presentato come denaro.</p>
      <Link href="/gift-card" className="mt-4 inline-flex rounded-xl bg-cyan-400 px-4 py-3 text-sm font-black text-[#062b45]">Vai alle Gift Card →</Link>
    </section>
    <section className="grid gap-3 sm:grid-cols-2">
      {features.map(([icon,name,body,href]) => <article key={name} className="rounded-2xl border border-white/10 bg-white/[.05] p-5">
        <div className="text-3xl">{icon}</div><h3 className="mt-3 text-lg font-black">{name}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
        {href && <Link href={href} className="mt-3 inline-flex text-sm font-black text-cyan-200 underline underline-offset-4">Apri servizio →</Link>}
      </article>)}
    </section>
    <aside className="rounded-2xl border border-amber-200/25 bg-amber-950/20 p-4 text-sm leading-6 text-amber-50">Questa pagina non è un conto bancario né un deposito: nessun saldo reale viene creato o custodito qui. I fondi reali, se attivati, saranno gestiti da un partner autorizzato. River Token resta separato dal denaro.</aside>
    <div className="text-center"><Link href="/riverssbank" className="text-sm font-bold text-cyan-200 underline">← Torna a RiverSSBank</Link></div>
  </FinancialAppShell>;
}
