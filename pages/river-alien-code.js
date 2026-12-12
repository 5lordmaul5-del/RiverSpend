import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

const alphabet = [
  ['A','⟊'],['B','⋔'],['C','⌁'],['D','⟐'],['E','⟡'],['F','⫶'],['G','⌖'],['H','⫷'],['I','⟟'],['J','⌇'],
  ['K','⟒'],['L','⌑'],['M','⋏'],['N','⫯'],['O','◉'],['P','⟠'],['Q','⧖'],['R','⫰'],['S','⧗'],['T','⟂'],
  ['U','⩔'],['V','⋎'],['W','⩘'],['X','⨳'],['Y','⟑'],['Z','⧖̸']
];
const numbers = [['0','⊙'],['1','⟃'],['2','⟄'],['3','⟅'],['4','⟆'],['5','⟇'],['6','⟈'],['7','⟉'],['8','⟌'],['9','⟍']];
const ligatures = [['CH','⋔⌁'],['GH','⌖⫷'],['SH','⧗⫷'],['TH','⟂⫷'],['PH','⟠⫷'],['QU','⧖⩔']];
const punctuation = [['.','⦿'],[',','⦾'],['?','⍰'],['!','⍣'],[':','∷'],[';','∴'],['-','⌁̲'],['(','⦅'],[')','⦆'],["'",'ˈ'],['"','ˮ'],['/','⫽']];
const vocabulary = [
  ['SPAZIO','⟐◉⟐'],['TERRA','⟊⋔⟊'],['MARTE','⟊⫰⟂'],['LUNA','⌑⩔⫊'],['SOLE','⧗◉⌑'],
  ['STELLA','⧗⟂⟡⌑'],['GALASSIA','⌖⟊⌑⟊⧗⧗⟟⟊'],['PIANETA','⟠⟟⟊⫯⟡⟂⟊'],
  ['NAVICELLA','⫯⟊⋎⟟⌁⟡⌑⌑⟊'],['CONTATTO','⌁◉⫯⟂⟊⟂⟂◉'],['MESSAGGIO','⋏⟡⧗⧗⟊⌖⌖⟟◉'],
  ['SALUTO','⧗⟊⌑⩔⟂◉'],['OSSERVO','◉⧗⧗⟡⫰⋎◉'],['ASCOLTO','⟊⧗⌁◉⌑⟂◉'],
  ['AMICO','⟊⋏⟟⌁◉'],['VITA','⋎⟟⟂⟊'],['ENERGIA','⟡⫯⟡⫰⌖⟟⟊'],['ACQUA','⟊⌁⧖⩔⟊'],
  ['ALIENO','⟊⌑⟟⟡⫯◉'],['GALASSIE','⌖⟊⌑⟊⧗⧗⟟⟡'],['PIANETI','⟠⟟⟊⫯⟡⟂⟟'],
  ['CIVILTA','⌁⟟⋎⟟⌑⟂⟊'],['AVVISTAMENTO','⟊⋎⋎⟟⧗⟂⟊⋏⟡⫯⟂◉'],['UFO','⩔⫶◉'],['OVNI','◉⋎⫯⟟'],
  ['GRIGIO','⋖⫰⟟⌖⟟◉'],['EXTRATERRESTRE','⟡⨳⟂⫰⟊⟂⟡⫰⫰⟡'],['COSMO','⌁◉⧗⋏◉'],
  ['ORBITA','◉⫰⋔⟟⟂⟊'],['SATELLITE','⧗⟊⟂⟡⌑⌑⟟⟂⟡'],['STAZIONE','⧗⟂⟊⧗⟟◉⫯⟡'],
  ['FREQUENZA','⫶⫰⟡⧖⩔⟡⫯⧗⟊'],['SEGNALE','⧗⟡⌖⫯⟊⌑⟡'],['RISPOSTA','⫰⟟⧗⟠◉⧗⟂⟊'],
  ['PACE','⟠⟊⌁⟡'],['PERICOLO','⟠⟡⫰⟟⌁◉⌑◉'],['AIUTO','⟊⟟⩔⟂◉'],['ARRIVEDERCI','⟊⫰⫰⟟⋎⟡⟐⟡⫰⌁⟟'],
  ['ESPLORAZIONE','⟡⧗⟠⌑◉⫰⟊⧗⟟◉⫯⟡'],['UNIVERSO','⩔⫯⟟⋎⟡⫰⧗◉'],['PORTALE','⟠◉⫰⟂⟊⌑⟡'],['DIMENSIONE','⟐⟟⋏⟡⫯⧗⟟◉⫯⟡']
].map(([plain,glyph]) => [plain.toUpperCase(),glyph]);
const vocabularyLongestFirst = [...vocabulary].sort((a,b) => b[0].length-a[0].length);
const grammarMarks = [['⍰','Domanda'],['⊘','Negazione'],['⟢','Futuro'],['⟣','Passato'],['✧','Enfasi']];
const grammarDecode = Object.fromEntries(grammarMarks.map(([glyph,label]) => [glyph, '[' + label.toUpperCase() + ']']));
const wordBreak = '⋮';
const encodeMap = Object.fromEntries([...alphabet, ...numbers, ...ligatures, ...punctuation]);
const decodeMap = Object.fromEntries([...alphabet, ...numbers, ...ligatures, ...punctuation, ...vocabulary].map(([plain,glyph]) => [glyph,plain]));
const longestFirst = [...ligatures].sort((a,b) => b[0].length-a[0].length);

function encodeText(input) {
  const normalized = input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const tokens = [];
  for (let i=0; i<normalized.length;) {
    const ch = normalized[i];
    if (/\s/.test(ch)) { if (tokens.at(-1) !== wordBreak) tokens.push(wordBreak); i++; continue; }
    const isWordStart = i === 0 || !/[A-Z]/.test(normalized[i-1]);
    const word = isWordStart && vocabularyLongestFirst.find(([plain]) => normalized.startsWith(plain,i) && (i + plain.length === normalized.length || !/[A-Z]/.test(normalized[i + plain.length])));
    if (word) { tokens.push(word[1]); i += word[0].length; continue; }
    const pair = longestFirst.find(([plain]) => normalized.startsWith(plain,i));
    if (pair) { tokens.push(pair[1]); i += pair[0].length; continue; }
    tokens.push(encodeMap[ch] || ch);
    i++;
  }
  return tokens.filter((token,index) => token !== wordBreak || index === 0 || tokens[index-1] !== wordBreak).join(' ');
}
function decodeText(input) {
  return input.trim().split(/\s+/).filter(Boolean).map(token => token === wordBreak ? ' ' : (grammarDecode[token] || decodeMap[token] || token)).join('').replace(/\s+/g,' ');
}

export default function RiverAlienCode() {
  const [mode,setMode] = useState('encode');
  const [value,setValue] = useState('');
  const output = useMemo(() => mode === 'encode' ? encodeText(value) : decodeText(value), [mode,value]);
  const [copyMessage,setCopyMessage] = useState('');
  const [archiveName,setArchiveName] = useState('');
  const [archiveItems,setArchiveItems] = useState([]);
  const [archiveNotice,setArchiveNotice] = useState('');
  const [selectedArchiveIds,setSelectedArchiveIds] = useState([]);
  useEffect(() => { try { const saved = JSON.parse(window.localStorage.getItem('riverspace-rac-archive') || '[]'); if (Array.isArray(saved)) setArchiveItems(saved); } catch { setArchiveItems([]); } }, []);
  function persistArchive(items) { setArchiveItems(items); try { window.localStorage.setItem('riverspace-rac-archive', JSON.stringify(items)); setArchiveNotice('Archivio aggiornato su questo dispositivo.'); } catch { setArchiveNotice('Spazio di archiviazione non disponibile.'); } }
  function saveToArchive() { if (!value.trim()) { setArchiveNotice('Scrivi o crea prima un messaggio.'); return; } const item = { id: Date.now(), title: archiveName.trim() || 'Messaggio RAC', mode, text: value, marks: mode === 'encode' ? activeMarks : [], savedAt: new Date().toISOString() }; persistArchive([item, ...archiveItems].slice(0,100)); setArchiveName(''); }
  function loadFromArchive(item) { setMode(item.mode || 'encode'); setValue(item.text || ''); setActiveMarks(item.marks || []); setCopyMessage(''); setArchiveNotice('Messaggio caricato nel convertitore.'); }
  function deleteFromArchive(id) { persistArchive(archiveItems.filter(item => item.id !== id)); }
  function racShareText(item) {
    const source = item.text || '';
    const encoded = item.mode === 'decode' ? decodeText(source) : encodeText(source) + ((item.marks || []).length ? ' ' + item.marks.join(' ') : '');
    return '• ' + (item.title || 'Messaggio RAC') + '\n' + source + '\nRAC: ' + encoded;
  }
  async function shareMessage(item) {
    const entry = item || { title: archiveName.trim() || 'Messaggio RAC', text: value, mode, marks: activeMarks };
    if (!entry.text.trim()) { setArchiveNotice('Non c’è un messaggio da condividere.'); return; }
    await shareMessages([entry]);
  }
  async function shareMessages(items) {
    const validItems = items.filter(item => item && item.text && item.text.trim()).slice(0, 20);
    if (!validItems.length) { setArchiveNotice('Seleziona almeno un messaggio.'); return; }
    const title = validItems.length === 1 ? 'SpaceSignals · ' + (validItems[0].title || 'Messaggio RAC') : 'SpaceSignals · ' + validItems.length + ' messaggi RAC';
    const shareData = { title, text: validItems.map(racShareText).join('\n\n') };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
        await navigator.share(shareData);
        setArchiveNotice(validItems.length + ' messaggi pronti per la condivisione. Scegli una chat o più destinatari nell’app che aprirai.');
        setSelectedArchiveIds([]);
      } else {
        await navigator.clipboard.writeText(title + '\n\n' + shareData.text);
        setArchiveNotice(validItems.length + ' messaggi copiati. Incollali in una chat o in una conversazione di gruppo.');
      }
    } catch (error) {
      if (error && error.name === 'AbortError') setArchiveNotice('Condivisione annullata.');
      else setArchiveNotice('Condivisione non disponibile. Riprova con Copia o con un browser compatibile.');
    }
  }
  function sendToSpaceSignals(items) {
    const validItems = items.filter(item => item && item.text && item.text.trim()).slice(0, 20);
    if (!validItems.length) { setArchiveNotice('Seleziona almeno un messaggio.'); return; }
    const payload = {
      version: 1,
      createdAt: new Date().toISOString(),
      messages: validItems.map(item => ({
        title: item.title || 'Messaggio RAC',
        original: item.text,
        mode: item.mode || 'encode',
        marks: item.marks || [],
        rac: item.mode === 'decode' ? decodeText(item.text) : encodeText(item.text) + ((item.marks || []).length ? ' ' + item.marks.join(' ') : '')
      }))
    };
    try {
      window.localStorage.setItem('riverspace-rac-pending-share', JSON.stringify(payload));
      window.location.assign('/riverspace-signals?racShare=1');
    } catch {
      setArchiveNotice('Impossibile preparare la condivisione su questo dispositivo.');
    }
  }
  function toggleArchiveSelection(id) {
    setSelectedArchiveIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  }

  const [activeMarks,setActiveMarks] = useState([]);
  const [subject,setSubject] = useState('IO');
  const [action,setAction] = useState('SALUTO');
  const [recipient,setRecipient] = useState('TE');
  const [place,setPlace] = useState('NELLO SPAZIO');
  function buildPhrase() { const phrase = [subject, action, recipient, place].filter(Boolean).join(' '); setMode('encode'); setValue(phrase); setCopyMessage(''); }
  const finalOutput = mode === 'encode' ? [output, ...activeMarks].filter(Boolean).join(' ') : output;
  function toggleMark(glyph) { setActiveMarks(current => current.includes(glyph) ? current.filter(mark => mark !== glyph) : [...current, glyph]); setCopyMessage(''); }
  async function copyOutput() {
    try { await navigator.clipboard.writeText(finalOutput); setCopyMessage('Copiato!'); }
    catch { setCopyMessage('Copia non disponibile su questo browser.'); }
  }
  return <main className="min-h-screen bg-[#061b2b] px-4 py-8 text-cyan-50">
    <div className="mx-auto max-w-4xl">
      <Link href="/riverspace-signals" className="text-sm text-cyan-300 hover:text-white">← Torna a SpaceSignals</Link>
      <header className="my-8 rounded-3xl border border-cyan-300/25 bg-gradient-to-br from-[#0d4052] to-[#101b36] p-6 text-center shadow-2xl">
        <div className="text-xs font-bold tracking-[.35em] text-amber-300">SPACESIGNALS · BY RIVERSPEND</div>
        <h1 className="mt-3 text-3xl font-black tracking-wide md:text-5xl">RIVER ALIEN CODE</h1>
        <p className="mt-2 text-sm tracking-[.25em] text-cyan-200">RAC · VERSIONE 2.0</p>
        <p className="mx-auto mt-4 max-w-2xl text-sm text-cyan-50/80">Il nostro alfabeto simbolico si amplia: lettere, numeri e legature speciali per comporre messaggi in codice River Alien.</p>
      </header>
      <section className="mb-6 rounded-2xl border border-amber-300/30 bg-gradient-to-br from-[#102d3c] to-[#171d35] p-4 md:p-6">
        <h2 className="text-xl font-bold text-amber-300">Compositore di frasi RAC</h2>
        <p className="mb-4 mt-1 text-xs text-cyan-100/70">Costruisci un messaggio scegliendo i suoi elementi. La frase verrà trasferita al convertitore RAC.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm">Soggetto
            <select value={subject} onChange={e=>setSubject(e.target.value)} className="mt-1 w-full rounded-lg border border-cyan-200/20 bg-[#031321] p-3 text-white"><option>IO</option><option>NOI</option><option>TU</option><option>VOI</option><option>IL MESSAGGIO</option><option>LA NAVICELLA</option></select>
          </label>
          <label className="text-sm">Azione
            <select value={action} onChange={e=>setAction(e.target.value)} className="mt-1 w-full rounded-lg border border-cyan-200/20 bg-[#031321] p-3 text-white"><option>SALUTO</option><option>OSSERVO</option><option>ASCOLTO</option><option>ARRIVO</option><option>PARTO</option><option>CERCO</option><option>COMUNICO</option><option>PROTEGGO</option></select>
          </label>
          <label className="text-sm">Destinatario
            <select value={recipient} onChange={e=>setRecipient(e.target.value)} className="mt-1 w-full rounded-lg border border-cyan-200/20 bg-[#031321] p-3 text-white"><option>TE</option><option>VOI</option><option>LA TERRA</option><option>GLI AMICI</option><option>NESSUNO</option></select>
          </label>
          <label className="text-sm">Luogo
            <select value={place} onChange={e=>setPlace(e.target.value)} className="mt-1 w-full rounded-lg border border-cyan-200/20 bg-[#031321] p-3 text-white"><option>NELLO SPAZIO</option><option>SULLA TERRA</option><option>SU MARTE</option><option>NELLA GALASSIA</option><option>QUI</option><option>OLTRE LE STELLE</option></select>
          </label>
        </div>
        <button type="button" onClick={buildPhrase} className="mt-4 w-full rounded-xl bg-amber-300 px-4 py-3 font-bold text-slate-950">Crea frase e converti in RAC</button>
        <p className="mt-2 text-[11px] text-cyan-100/50">Le frasi sono modelli creativi: questa grammatica è in fase di sviluppo, non una lingua tradotta o scientificamente attestata.</p>
      </section>
      <section className="rounded-2xl border border-cyan-300/20 bg-white/5 p-4 md:p-6">
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button onClick={()=>{setMode('encode');setCopyMessage('');}} className={`rounded-xl px-3 py-3 font-bold ${mode==='encode'?'bg-cyan-300 text-slate-950':'bg-white/10'}`}>✦ Italiano → RAC</button>
          <button onClick={()=>{setMode('decode');setCopyMessage('');}} className={`rounded-xl px-3 py-3 font-bold ${mode==='decode'?'bg-amber-300 text-slate-950':'bg-white/10'}`}>✧ RAC → Italiano</button>
        </div>
        <label className="mb-2 block text-sm font-semibold text-cyan-100">{mode==='encode'?'Scrivi il tuo messaggio':'Incolla i simboli RAC'}</label>
        <textarea value={value} onChange={e=>{setValue(e.target.value);setCopyMessage('');}} rows={4} placeholder={mode==='encode'?'NON SIAMO SOLI 2026…':'⫯ ◉ ⫯ ⋮ ⧗ ◉ ⌑ ⟟'} className="w-full rounded-xl border border-cyan-200/20 bg-[#031321] p-4 text-lg text-white outline-none focus:border-cyan-300" />
        <div className="mt-4 rounded-xl border border-amber-300/20 bg-black/20 p-4">
          <div className="mb-2 text-xs font-bold uppercase tracking-widest text-amber-300">Risultato RAC</div>
          <div className="min-h-12 break-words text-2xl leading-relaxed text-cyan-100">{finalOutput || 'Il tuo messaggio apparirà qui'}</div>
          <button onClick={()=>shareMessage()} disabled={!value.trim()} className="mt-3 mr-2 rounded-lg border border-cyan-200/30 px-4 py-2 text-sm font-bold text-cyan-100 disabled:opacity-40">Condividi</button>\n          <button onClick={copyOutput} disabled={!finalOutput} className="mt-3 rounded-lg bg-amber-300 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-40">Copia risultato</button>
          {copyMessage && <span role="status" className="ml-3 text-sm text-cyan-200">{copyMessage}</span>}
        </div>
        <p className="mt-3 text-xs text-cyan-100/60">Il separatore ⋮ indica uno spazio tra le parole. Gli accenti vengono convertiti nella lettera base; anche la punteggiatura comune ha ora glifi dedicati.</p>
      </section>
<section className="mt-6 rounded-2xl border border-amber-300/20 bg-white/5 p-4 md:p-6">
        <h2 className="mb-2 text-xl font-bold">Grammatica RAC · marcatori di significato</h2>
        <p className="mb-4 text-xs text-cyan-100/60">Aggiungi un segno al messaggio codificato per indicare il tono o il tempo della frase.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{grammarMarks.map(([glyph,label]) => <button type="button" key={glyph} aria-pressed={activeMarks.includes(glyph)} onClick={() => toggleMark(glyph)} className={"rounded-xl border p-3 text-center " + (activeMarks.includes(glyph) ? "border-amber-300 bg-amber-300/20" : "border-white/10 bg-[#0b2b3c]")}><span className="block text-2xl text-amber-300">{glyph}</span><span className="text-xs">{label}</span><span className="mt-1 block text-[10px]">{activeMarks.includes(glyph) ? "Aggiunto" : "Aggiungi"}</span></button>)}</div>
      </section>

      <section className="mt-6 rounded-2xl border border-amber-300/30 bg-gradient-to-br from-[#102d3c] to-[#171d35] p-4 md:p-6">
        <h2 className="mb-2 text-xl font-bold text-amber-300">Archivio messaggi RAC</h2>
        <p className="mb-4 text-xs text-cyan-100/60">Conserva i messaggi su questo dispositivo e riaprili quando vuoi. Non sono sincronizzati tra telefoni.</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={archiveName} onChange={e=>setArchiveName(e.target.value)} placeholder="Nome del messaggio (facoltativo)" maxLength={60} className="min-w-0 flex-1 rounded-lg border border-cyan-200/20 bg-[#031321] p-3 text-white" />
          <button type="button" onClick={saveToArchive} disabled={!value.trim()} className="rounded-lg bg-amber-300 px-4 py-3 font-bold text-slate-950 disabled:opacity-40">Salva messaggio</button>
        </div>
        {archiveNotice && <p role="status" className="mt-2 text-xs text-cyan-200">{archiveNotice}</p>}
        <div className="mt-4 rounded-xl border border-cyan-200/20 bg-[#071d2c] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold">Seleziona più messaggi</span><button type="button" onClick={() => setSelectedArchiveIds(selectedArchiveIds.length === archiveItems.length ? [] : archiveItems.map(item => item.id))} className="text-xs text-cyan-200 underline">{selectedArchiveIds.length === archiveItems.length ? 'Deseleziona tutti' : 'Seleziona tutti'}</button></div>
          <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-xs text-cyan-100/60">{selectedArchiveIds.length} selezionati · massimo 20 per invio</span><button type="button" disabled={!selectedArchiveIds.length} onClick={() => shareMessages(archiveItems.filter(item => selectedArchiveIds.includes(item.id)).slice(0,20))} className="rounded-lg bg-amber-300 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">Condividi selezionati</button><button type="button" disabled={!selectedArchiveIds.length} onClick={() => sendToSpaceSignals(archiveItems.filter(item => selectedArchiveIds.includes(item.id)))} className="rounded-lg border border-cyan-200/30 px-3 py-2 text-xs font-bold text-cyan-100 disabled:opacity-40">Invia a più utenti in SpaceSignals</button></div>
          <p className="mt-2 text-[11px] text-cyan-100/50">Nel menu Android scegli l’app e, se supportato, più destinatari o un gruppo. L’invio multiplo diretto dentro SpaceSignals sarà il passaggio successivo.</p>
        </div>
        <div className="mt-4 space-y-2">
          {archiveItems.length === 0 ? <p className="rounded-lg bg-black/20 p-3 text-sm text-cyan-100/60">Nessun messaggio salvato per ora.</p> : archiveItems.map(item => <div key={item.id} className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#0b2b3c] p-3 sm:flex-row sm:items-center"><label className="flex items-center gap-2 text-xs text-cyan-100"><input type="checkbox" checked={selectedArchiveIds.includes(item.id)} onChange={() => toggleArchiveSelection(item.id)} /> Seleziona</label>
            <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold">{item.title}</div><div className="truncate text-xs text-cyan-100/60">{item.text}</div><div className="mt-1 text-[10px] text-cyan-100/40">{item.savedAt ? new Date(item.savedAt).toLocaleString('it-IT') : ''}</div></div>
            <div className="flex shrink-0 gap-2"><button type="button" onClick={()=>shareMessage(item)} className="rounded-lg border border-cyan-200/30 px-3 py-2 text-xs text-cyan-100">Condividi</button><button type="button" onClick={()=>loadFromArchive(item)} className="rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-slate-950">Apri</button><button type="button" onClick={()=>deleteFromArchive(item.id)} className="rounded-lg border border-red-300/30 px-3 py-2 text-xs text-red-200">Elimina</button></div>
          </div>)}
        </div>
      </section>
      <section className="mt-6 rounded-2xl border border-amber-300/20 bg-white/5 p-4 md:p-6">
        <h2 className="mb-2 text-xl font-bold text-amber-300">Vocabolario cosmico RAC</h2>
        <p className="mb-4 text-xs text-cyan-100/60">Le parole qui sotto hanno un glifo dedicato. Il convertitore le riconosce anche dentro una frase.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{vocabulary.map(([plain,glyph]) => <div key={plain} className="flex items-center justify-between rounded-xl bg-[#0b2b3c] p-3"><span className="text-xs font-semibold">{plain}</span><span className="text-xl text-amber-300">{glyph}</span></div>)}</div>
      </section>
      <section className="mt-6 rounded-2xl border border-cyan-300/20 bg-white/5 p-4 md:p-6">
        <h2 className="mb-4 text-xl font-bold">Alfabeto RAC · 26 glifi</h2>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-7">
          {alphabet.map(([letter,glyph])=><div key={letter} className="rounded-xl border border-white/10 bg-[#0b2b3c] p-3 text-center"><div className="text-3xl text-amber-300">{glyph}</div><div className="mt-1 text-xs font-bold text-cyan-100">{letter}</div></div>)}
        </div>
      </section>
      <section className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-cyan-300/20 bg-white/5 p-4 md:p-6">
          <h2 className="mb-4 text-xl font-bold">Numeri RAC</h2>
          <div className="grid grid-cols-5 gap-2">{numbers.map(([n,g])=><div key={n} className="rounded-xl bg-[#0b2b3c] p-3 text-center"><div className="text-2xl text-amber-300">{g}</div><div className="text-xs">{n}</div></div>)}</div>
        </div>
        <div className="rounded-2xl border border-cyan-300/20 bg-white/5 p-4 md:p-6">
          <h2 className="mb-2 text-xl font-bold">Legature speciali</h2>
          <p className="mb-3 text-xs text-cyan-100/60">Due lettere unite in un unico segno composto.</p>
          <div className="grid grid-cols-2 gap-2">{ligatures.map(([plain,glyph])=><div key={plain} className="flex items-center justify-between rounded-xl bg-[#0b2b3c] p-3"><span className="text-sm font-bold">{plain}</span><span className="text-2xl text-amber-300">{glyph}</span></div>)}</div>
        </div>
      </section>
      <section className="mt-6 rounded-2xl border border-cyan-300/20 bg-white/5 p-4 md:p-6"><h2 className="mb-3 text-xl font-bold">Segni di punteggiatura RAC</h2><div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">{punctuation.map(([plain,glyph])=><div key={plain} className="flex items-center justify-between rounded-xl bg-[#0b2b3c] p-3"><span className="font-bold">{plain}</span><span className="text-xl text-amber-300">{glyph}</span></div>)}</div></section>
      <p className="mt-6 text-center text-xs leading-relaxed text-cyan-100/50">RAC è un alfabeto creativo originale per SpaceSignals. Non rappresenta una lingua extraterrestre verificata e non è una cifratura adatta a proteggere informazioni riservate.</p>
    </div>
  </main>;
}
