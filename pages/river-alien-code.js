import { useMemo, useState } from 'react';
import Link from 'next/link';
const alphabet = [
  ['A','⟊'],['B','⋔'],['C','⌁'],['D','⟐'],['E','⟡'],['F','⫶'],['G','⌖'],['H','⫷'],['I','⟟'],['J','⌇'],
  ['K','⟒'],['L','⌑'],['M','⋏'],['N','⫯'],['O','◉'],['P','⟠'],['Q','⧖'],['R','⫰'],['S','⌁̸'],['T','⟂'],
  ['U','⩔'],['V','⋎'],['W','⩘'],['X','⨳'],['Y','⟑'],['Z','⧗']
];
const encodeMap = Object.fromEntries(alphabet.map(([letter,glyph]) => [letter,glyph]));
const decodeMap = Object.fromEntries(alphabet.map(([letter,glyph]) => [glyph,letter]));
export default function RiverAlienCode() {
  const [mode,setMode] = useState('encode');
  const [value,setValue] = useState('');
  const output = useMemo(() => {
    if (mode === 'encode') return [...value.toUpperCase()].map(ch => encodeMap[ch] || (ch === ' ' ? '　' : ch)).join(' ');
    return value.split(/\s+/).map(token => decodeMap[token] || token).join('');
  },[mode,value]);
  return <main className="min-h-screen bg-[#061b2b] px-4 py-8 text-cyan-50">
    <div className="mx-auto max-w-3xl">
      <Link href="/riverspace-signals" className="text-sm text-cyan-300 hover:text-white">← Torna a SpaceSignals</Link>
      <header className="my-8 rounded-3xl border border-cyan-300/25 bg-gradient-to-br from-[#0d4052] to-[#101b36] p-6 text-center shadow-2xl">
        <div className="text-xs font-bold tracking-[.35em] text-amber-300">SPACESIGNALS · BY RIVERSPEND</div>
        <h1 className="mt-3 text-3xl font-black tracking-wide md:text-5xl">RIVER ALIEN CODE</h1>
        <p className="mt-2 text-sm tracking-[.25em] text-cyan-200">RAC · ALFABETO ORIGINALE</p>
        <p className="mx-auto mt-4 max-w-xl text-sm text-cyan-50/80">Un codice simbolico ideato per SpaceSignals. Ogni glifo rappresenta una lettera: scrivi un messaggio e convertilo, oppure decodifica una sequenza RAC.</p>
      </header>
      <section className="rounded-2xl border border-cyan-300/20 bg-white/5 p-4 md:p-6">
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button onClick={()=>setMode('encode')} className={`rounded-xl px-3 py-3 font-bold ${mode==='encode'?'bg-cyan-300 text-slate-950':'bg-white/10'}`}>✦ Italiano → RAC</button>
          <button onClick={()=>setMode('decode')} className={`rounded-xl px-3 py-3 font-bold ${mode==='decode'?'bg-amber-300 text-slate-950':'bg-white/10'}`}>✧ RAC → Italiano</button>
        </div>
        <label className="mb-2 block text-sm font-semibold text-cyan-100">{mode==='encode'?'Scrivi il tuo messaggio':'Inserisci i simboli RAC (separati da spazi)'}</label>
        <textarea value={value} onChange={e=>setValue(e.target.value)} rows={4} placeholder={mode==='encode'?'NON SIAMO SOLI…':'⫯ ◉ ⫯'} className="w-full rounded-xl border border-cyan-200/20 bg-[#031321] p-4 text-lg text-white outline-none focus:border-cyan-300" />
        <div className="mt-4 rounded-xl border border-amber-300/20 bg-black/20 p-4">
          <div className="mb-2 text-xs font-bold uppercase tracking-widest text-amber-300">Risultato</div>
          <div className="min-h-12 break-words text-2xl leading-relaxed text-cyan-100">{output || 'Il tuo messaggio apparirà qui'}</div>
          <button onClick={()=>navigator.clipboard?.writeText(output)} disabled={!output} className="mt-3 rounded-lg bg-amber-300 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-40">Copia codice</button>
        </div>
      </section>
      <section className="mt-6 rounded-2xl border border-cyan-300/20 bg-white/5 p-4 md:p-6">
        <h2 className="mb-4 text-xl font-bold">L’alfabeto RAC</h2>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-7">
          {alphabet.map(([letter,glyph])=><div key={letter} className="rounded-xl border border-white/10 bg-[#0b2b3c] p-3 text-center"><div className="text-3xl text-amber-300">{glyph}</div><div className="mt-1 text-xs font-bold text-cyan-100">{letter}</div></div>)}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-cyan-100/60">Prima versione: 26 glifi per le lettere A–Z. Spazi e punteggiatura vengono conservati. È un alfabeto creativo per messaggi e gioco, non una lingua extraterrestre verificata né una cifratura sicura.</p>
      </section>
    </div>
  </main>;
}
