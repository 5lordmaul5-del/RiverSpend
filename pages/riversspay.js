import Link from 'next/link';
import FinancialAppShell from '../components/FinancialAppShell';

const actions = [
  ['🛍️', 'Paga nello Shop', 'Vai al checkout RiverSpendShop e scegli uno dei metodi di pagamento effettivamente disponibili.', '/checkout', 'Apri checkout'],
  ['💳', 'Carta salvata', 'Integrazione prevista tramite token sicuri del provider: RiverSpend non conserverà numero completo e CVV.', null, 'In preparazione'],
  ['🔁', 'Pagamenti ricorrenti', 'Abbonamenti solo con consenso esplicito, importo e frequenza chiari e possibilità di disdetta.', null, 'In preparazione'],
  ['↩️', 'Rimborsi e ricevute', 'Consultazione degli esiti e delle ricevute restituiti dal provider di pagamento.', null, 'In preparazione']
];

export default function RiverSSPay() {
  return <FinancialAppShell title="RiverSSPay" icon="💳" eyebrow="Pagamenti semplici e protetti" description="L'interfaccia di pagamento RiverSpend. RiverSSPay coordina l'esperienza utente mentre RiverPay resta il motore tecnico esistente: niente doppio circuito e niente doppio registro contabile.">
    <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-950/60 to-[#0b2b43] p-5">
      <div className="text-xs font-black uppercase tracking-widest text-cyan-200">Checkout RiverSpend</div>
      <h2 className="mt-2 text-2xl font-black">Paga nello Shop</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">Gli acquisti vengono instradati al checkout esistente. I metodi mostrati e l'esito del pagamento dipendono dalla configurazione effettiva del provider.</p>
      <Link href="/checkout" className="mt-4 inline-flex rounded-xl bg-cyan-400 px-4 py-3 text-sm font-black text-[#062b45]">Apri checkout RiverSpend →</Link>
    </section>
    <section className="grid gap-3 sm:grid-cols-2">
      {actions.map(([icon,name,body,href,action]) => <article key={name} className="rounded-2xl border border-white/10 bg-white/[.05] p-5">
        <div className="text-3xl">{icon}</div><h3 className="mt-3 text-lg font-black">{name}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
        {href ? <Link href={href} className="mt-3 inline-flex text-sm font-black text-cyan-200 underline underline-offset-4">{action} →</Link> : <span className="mt-3 inline-flex text-xs font-bold text-amber-200">{action}</span>}
      </article>)}
    </section>
    <aside className="rounded-2xl border border-amber-200/25 bg-amber-950/20 p-4 text-sm leading-6 text-amber-50">RiverSSPay è l'interfaccia di prodotto; RiverPay resta il livello tecnico di pagamento. Questa pagina non esegue trasferimenti autonomi e non duplica il registro contabile. Le operazioni reali dipendono dai provider abilitati e dai relativi controlli.</aside>
    <div className="text-center"><Link href="/riverssbank" className="text-sm font-bold text-cyan-200 underline">← Torna a RiverSSBank</Link></div>
  </FinancialAppShell>;
}
