import Link from 'next/link';
import FinancialAppShell from '../components/FinancialAppShell';

const methods = [
  ['💳', 'Carte Visa e Mastercard', 'Pagamento online con carta tramite provider autorizzato.', 'Da integrare'],
  ['📱', 'Apple Pay e Google Pay', 'Checkout contactless online tramite wallet del dispositivo, se supportato dal provider.', 'Da integrare'],
  ['📶', 'Contactless NFC nei negozi', 'Pagamento al POS oppure Tap to Pay su Android tramite acquirer abilitato; non basta attivare il chip NFC dell’app.', 'Da integrare'],
  ['⚡', 'Bonifico SEPA istantaneo', 'Pagamento da conto bancario con conferma dell’esito attraverso provider/open banking.', 'Da integrare'],
  ['🏦', 'Bonifico bancario ordinario', 'Alternativa con verifica dell’accredito prima di confermare l’ordine.', 'Disponibilità da verificare'],
  ['🅿️', 'PayPal', 'Reindirizzamento e conferma tramite l’integrazione PayPal esistente, se configurata.', 'Già presente nel checkout, da collaudare'],
  ['🎁', 'RiverSpend Gift Card', 'Codice riscattabile nello Shop; saldo e regole da implementare e verificare.', 'Da realizzare'],
  ['🚚', 'Pagamento alla consegna', 'Contanti al venditore/corriere secondo le condizioni dell’ordine.', 'Opzione già presente nel checkout']
];

const actions = [
  ['🛍️', 'Paga nello Shop', 'Apri il checkout RiverSpendShop e scegli i metodi effettivamente abilitati.', '/checkout', 'Apri checkout'],
  ['💳', 'Carta salvata', 'Tokenizzazione gestita dal provider: RiverSpend non conserva il numero completo della carta né il CVV.', null, 'Da integrare'],
  ['🔁', 'Pagamenti ricorrenti', 'Abbonamenti solo con consenso esplicito, prezzo e frequenza chiari e disdetta semplice.', null, 'Da integrare'],
  ['↩️', 'Rimborsi e ricevute', 'Consultazione degli esiti e delle ricevute restituite dal provider.', null, 'Da integrare']
];

export default function RiverSSPay() {
  return <FinancialAppShell title="RiverSSPay" icon="💳" eyebrow="Pagamenti semplici e protetti" description="Un’unica interfaccia per i pagamenti RiverSpend. RiverPay resta il motore tecnico centrale: niente doppio circuito e niente doppio registro contabile.">
    <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-950/60 to-[#0b2b43] p-5">
      <div className="text-xs font-black uppercase tracking-widest text-cyan-200">Checkout RiverSpend</div>
      <h2 className="mt-2 text-2xl font-black">Scegli come pagare</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">L’obiettivo è offrire pagamenti online e contactless nei negozi. Le modalità qui sotto indicano la roadmap, non un’attivazione automatica.</p>
      <Link href="/checkout" className="mt-4 inline-flex rounded-xl bg-cyan-400 px-4 py-3 text-sm font-black text-[#062b45]">Apri checkout RiverSpend →</Link>
    </section>
    <section>
      <div className="mb-3 text-xs font-black uppercase tracking-widest text-cyan-300">Metodi di pagamento</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {methods.map(([icon,name,body,status]) => <article key={name} className="rounded-2xl border border-white/10 bg-white/[.05] p-4">
          <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="text-2xl">{icon}</span><h3 className="font-black">{name}</h3></div><span className="shrink-0 rounded-full border border-amber-200/20 bg-amber-200/10 px-2 py-1 text-[10px] font-bold text-amber-100">{status}</span></div>
          <p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
        </article>)}
      </div>
    </section>
    <section className="grid gap-3 sm:grid-cols-2">
      {actions.map(([icon,name,body,href,action]) => <article key={name} className="rounded-2xl border border-white/10 bg-white/[.05] p-5">
        <div className="text-3xl">{icon}</div><h3 className="mt-3 text-lg font-black">{name}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
        {href ? <Link href={href} className="mt-3 inline-flex text-sm font-black text-cyan-200 underline underline-offset-4">{action} →</Link> : <span className="mt-3 inline-flex text-xs font-bold text-amber-200">{action}</span>}
      </article>)}
    </section>
    <aside className="rounded-2xl border border-amber-200/25 bg-amber-950/20 p-4 text-sm leading-6 text-amber-50"><strong>Trasparenza:</strong> RiverSSPay è l’interfaccia; RiverPay è il livello tecnico. Le opzioni con stato “Da integrare” non sono abilitate e non incassano denaro. Il contactless fisico richiede un POS/acquirer o un servizio Tap to Pay compatibile; NFC da solo non abilita l’accettazione di pagamenti.</aside>
    <div className="text-center"><Link href="/riverssbank" className="text-sm font-bold text-cyan-200 underline">← Torna a RiverSSBank</Link></div>
  </FinancialAppShell>;
}
