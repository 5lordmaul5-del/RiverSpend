import { useState } from 'react';

const POWER_GROUPS = [
  { title: 'Avatar e trasformazioni', icon: '👽', items: ['Mutaforma alieno, cyborg e robot', 'Aura di fuoco, ghiaccio, elettricità e luce', 'Maschere facciali AR, solo con permesso fotocamera', 'Avatar evolutivo e accessori cosmici'] },
  { title: 'Chat e trasmissioni', icon: '📡', items: ['Messaggio dallo Spazio Profondo con suoni', 'Voce aliena e riverbero cosmico', 'Messaggi olografici e scie luminose', 'Portale animato all’apertura della conversazione'] },
  { title: 'Universo personale', icon: '🪐', items: ['Astronave personalizzabile', 'Pianeta e base personale', 'Animali alieni e collezioni', 'Missioni, cristalli, minerali e portali'] },
  { title: 'Social galattico', icon: '🌠', items: ['Gruppi intergalattici e sale tematiche', 'Regali spaziali', 'Sfide tra pianeti e missioni condivise', 'Oggetti estetici rari'] }
];

export default function SignalsGalaxyPowers({ premiumUnlocked = false, onUpgrade }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={() => setOpen(true)} className="shrink-0 rounded-full border border-fuchsia-300 bg-gradient-to-r from-indigo-950 to-fuchsia-950 px-3 py-1.5 text-xs font-black text-fuchsia-100 shadow">✨ SUPERPOTERI</button>
    {open && <div className="fixed inset-0 z-[115] grid place-items-center overflow-y-auto bg-slate-950/80 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-galaxy-powers-title">
      <section className="my-auto max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-fuchsia-300/50 bg-slate-950 p-4 text-white shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div><div className="text-3xl">🌌👽</div><h2 id="signals-galaxy-powers-title" className="mt-1 text-2xl font-black text-fuchsia-100">Superpoteri Galattici</h2><p className="mt-1 text-xs text-slate-300">Personalizza il tuo alter ego e costruisci il tuo universo.</p></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Chiudi" className="rounded-full bg-white/10 px-3 py-2 text-lg">✕</button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {POWER_GROUPS.map(group => <article key={group.title} className="rounded-2xl border border-indigo-400/30 bg-gradient-to-br from-indigo-950 to-slate-900 p-3">
            <h3 className="font-extrabold text-cyan-100">{group.icon} {group.title}</h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-200">{group.items.map(item => <li key={item}>✦ {item}</li>)}</ul>
            <div className="mt-3 rounded-xl bg-black/25 px-2.5 py-2 text-[10px] font-bold text-fuchsia-200">FUNZIONI EXTRA · IN SVILUPPO</div>
          </article>)}
        </div>
        <div className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-950/30 p-3 text-xs leading-relaxed text-amber-100">
          <strong>Attivazione e prezzi:</strong> Signals mantiene il piano gratuito. Al momento è già previsto un unico sblocco Premium a 2 € una tantum; non sono ancora configurati acquisti separati da 5 € o 9,90 €. Le nuove esperienze saranno abilitate solo dopo sviluppo e collaudo. Fotocamera, microfono e suoni richiederanno sempre un'azione esplicita.
        </div>
        {!premiumUnlocked && <button type="button" onClick={() => { setOpen(false); onUpgrade?.('Signals Premium'); }} className="mt-4 w-full rounded-xl bg-gradient-to-r from-fuchsia-700 to-indigo-700 px-4 py-3 text-sm font-black text-white">Scopri lo sblocco Premium già disponibile</button>}
        {premiumUnlocked && <p className="mt-4 rounded-xl bg-emerald-950/60 p-3 text-xs text-emerald-200">Premium risulta già sbloccato su questo account. Le nuove esperienze galattiche sono ancora in sviluppo e non vengono presentate come già attive.</p>}
        <button type="button" onClick={() => setOpen(false)} className="mt-3 w-full rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold text-slate-200">Torna alla chat</button>
      </section>
    </div>}
  </>;
}
