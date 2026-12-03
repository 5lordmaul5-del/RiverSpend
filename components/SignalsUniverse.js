import { useMemo, useState } from 'react';

const ALPHABET = {
  A:'⟡', B:'⌖', C:'⋔', D:'⟁', E:'⟒', F:'⟟', G:'⟊', H:'⟐',
  I:'⟑', J:'⟇', K:'⌁', L:'⋉', M:'⟟̇', N:'⟒̇', O:'⊙', P:'⟠',
  Q:'⌬', R:'⟟̄', S:'⋊', T:'⟊̄', U:'⋎', V:'⩙', W:'⋏', X:'⨳',
  Y:'⟔', Z:'⟕', '0':'◉', '1':'⊙', '2':'⊛', '3':'⌾', '4':'⌽',
  '5':'⦿', '6':'⦾', '7':'⧖', '8':'⧗', '9':'⧘', ' ':' / '
};
const REVERSE = Object.fromEntries(Object.entries(ALPHABET).filter(([k]) => k !== ' ').map(([k,v]) => [v,k]));
const WORLDS = [
  { id:'nebula', name:'Nebulosa', emoji:'🌌', description:'Nebulosa viola e stelle lontane', style:'radial-gradient(circle at 25% 25%, #f0abfc, transparent 30%), radial-gradient(circle at 75% 70%, #38bdf8, transparent 32%), linear-gradient(135deg,#100b35,#312e81,#07152d)' },
  { id:'mars', name:'Pianeta rosso', emoji:'🪐', description:'Orizzonte alieno color rame', style:'radial-gradient(ellipse at 50% 110%, #fb923c, transparent 45%), linear-gradient(145deg,#240b18,#7c2d12,#17112f)' },
  { id:'ice', name:'Mondo di ghiaccio', emoji:'❄️', description:'Ghiacciai blu e aurora', style:'radial-gradient(ellipse at 70% 20%, #a5f3fc, transparent 35%), linear-gradient(145deg,#082f49,#155e75,#312e81)' },
  { id:'station', name:'Stazione orbitale', emoji:'🛸', description:'Interno futuristico di una stazione', style:'radial-gradient(circle at 50% 35%, #64748b, transparent 30%), linear-gradient(135deg,#020617,#164e63,#111827)' }
];
const MASKS = [
  { id:'classic', name:'Alieno classico', face:'👽' },
  { id:'robot', name:'Cyborg', face:'🤖' },
  { id:'cosmic', name:'Entità cosmica', face:'👾' },
  { id:'antenna', name:'Esploratore', face:'🛸' }
];

export default function SignalsUniverse({ open, onClose, onRequirePremium }) {
  const [tab, setTab] = useState('worlds');
  const [world, setWorld] = useState(WORLDS[0]);
  const [mask, setMask] = useState(MASKS[0]);
  const [source, setSource] = useState('');
  const [mode, setMode] = useState('encode');
  const output = useMemo(() => {
    const normalized = source.toUpperCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
    if (mode === 'encode') return Array.from(normalized).map(char => ALPHABET[char] ?? char).join('');
    return normalized.split(' ').map(token => REVERSE[token] ?? (token === '/' ? ' ' : token)).join('');
  }, [source, mode]);

  if (!open) return null;
  return <div className="fixed inset-0 z-[115] grid place-items-center bg-slate-950/80 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-universe-title">
    <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-violet-300/60 bg-slate-950 text-white shadow-2xl">
      <header className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-950 via-violet-950 to-cyan-950 px-4 py-4">
        <div><div className="text-[10px] font-bold uppercase tracking-[.25em] text-cyan-200">RiverSpaceSignals</div><h2 id="signals-universe-title" className="text-xl font-black">🌌 Universo alieno</h2></div>
        <button type="button" onClick={onClose} aria-label="Chiudi universo alieno" className="rounded-full border border-white/30 px-3 py-1 text-xl">×</button>
      </header>
      <nav className="flex gap-2 overflow-x-auto border-b border-white/10 p-3">
        {[['worlds','🪐 Sfondi'],['faces','👽 Facce'],['alphabet','🔣 Alfabeto']].map(([id,label]) => <button key={id} type="button" onClick={() => setTab(id)} className={'shrink-0 rounded-full px-4 py-2 text-xs font-bold ' + (tab===id ? 'bg-violet-500 text-white' : 'bg-white/10 text-violet-100')}>{label}</button>)}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'worlds' && <div className="space-y-3">
          <p className="text-sm text-slate-300">Scegli un ambiente extraterrestre da usare come tema e sfondo dell'esperienza Signals.</p>
          <div className="grid grid-cols-2 gap-3">{WORLDS.map(item => <button key={item.id} type="button" onClick={() => setWorld(item)} className={'overflow-hidden rounded-2xl border text-left ' + (world.id===item.id ? 'border-cyan-300 ring-2 ring-cyan-300/40' : 'border-white/15')}>
            <div className="grid h-24 place-items-center text-4xl" style={{background:item.style}}>{item.emoji}</div><div className="bg-white/5 p-3"><div className="text-sm font-bold">{item.name}</div><div className="mt-1 text-[11px] text-slate-300">{item.description}</div></div>
          </button>)}</div>
          <div className="rounded-xl border border-cyan-300/30 bg-cyan-950/40 p-3 text-xs text-cyan-100">Selezionato: {world.name}. La selezione è attualmente un'anteprima locale; l'applicazione come sfondo video richiede l'integrazione del motore videochiamate.</div>
        </div>}
        {tab === 'faces' && <div className="space-y-3">
          <p className="text-sm text-slate-300">Scegli la maschera aliena da portare nel catalogo effetti.</p>
          <div className="grid grid-cols-2 gap-3">{MASKS.map(item => <button key={item.id} type="button" onClick={() => setMask(item)} className={'rounded-2xl border p-4 text-center ' + (mask.id===item.id ? 'border-fuchsia-300 bg-fuchsia-950/60' : 'border-white/15 bg-white/5')}><div className="text-5xl">{item.face}</div><div className="mt-2 text-sm font-bold">{item.name}</div></button>)}</div>
          <div className="rounded-xl border border-fuchsia-300/30 bg-fuchsia-950/30 p-3 text-xs text-fuchsia-100">Effetto selezionato: {mask.name}. Questo catalogo è pronto come scelta grafica; il tracciamento del viso e le maschere AR in tempo reale non sono ancora collegati alla videocamera.</div>
        </div>}
        {tab === 'alphabet' && <div className="space-y-3">
          <p className="text-sm text-slate-300">Alfabeto extraterrestre originale RiverSignals. Puoi codificare testo e decodificare i simboli separati da spazi.</p>
          <div className="flex gap-2"><button type="button" onClick={() => setMode('encode')} className={'flex-1 rounded-xl px-3 py-2 text-xs font-bold ' + (mode==='encode'?'bg-cyan-600':'bg-white/10')}>Testo → alieno</button><button type="button" onClick={() => setMode('decode')} className={'flex-1 rounded-xl px-3 py-2 text-xs font-bold ' + (mode==='decode'?'bg-cyan-600':'bg-white/10')}>Alieno → testo</button></div>
          <textarea value={source} onChange={e=>setSource(e.target.value)} rows={3} placeholder={mode==='encode'?'Scrivi un messaggio…':'Incolla simboli alieni separati da spazi…'} className="w-full rounded-xl border border-white/20 bg-slate-900 p-3 text-sm text-white outline-none focus:border-cyan-300"/>
          <div className="min-h-20 break-words rounded-xl border border-cyan-300/30 bg-cyan-950/40 p-3"><div className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">Risultato</div><div className="mt-2 text-lg leading-relaxed">{output || 'Il risultato apparirà qui.'}</div></div>
          <div className="grid grid-cols-5 gap-2">{Object.entries(ALPHABET).filter(([key])=>key!==' ').map(([letter,glyph])=><div key={letter} className="rounded-lg bg-white/5 p-2 text-center"><div className="text-lg">{glyph}</div><div className="text-[10px] text-slate-400">{letter}</div></div>)}</div>
          <button type="button" onClick={() => { if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(output); }} disabled={!output} className="w-full rounded-xl bg-cyan-700 px-3 py-2 text-xs font-bold disabled:opacity-40">Copia risultato</button>
        </div>}
      </div>
      <footer className="flex items-center justify-between gap-2 border-t border-white/10 p-3"><span className="text-[10px] text-slate-400">Universo Signals · anteprima funzionale</span><button type="button" onClick={onRequirePremium} className="rounded-full border border-amber-300/50 px-3 py-2 text-xs font-bold text-amber-200">Funzioni Premium</button></footer>
    </section>
  </div>;
}
