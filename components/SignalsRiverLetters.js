// Lettere del Fiume — originali SpaceSignals by RiverSpend.
// Solo font di sistema, CSS e SVG disegnati da zero: nessuna copia.
import { useEffect, useRef, useState } from 'react';

export const RIVER_LETTER_STYLES = [
  { id: 'amore', icon: '💌', label: 'Amore', paper: 'linear-gradient(160deg,#fff1f2,#ffe4e6)', ink: '#881337', accent: '#e11d48', font: "'Segoe Script','Brush Script MT',cursive", seal: '❤️' },
  { id: 'medievale', icon: '🏰', label: 'Medievale', paper: 'linear-gradient(160deg,#fef3c7,#fde68a)', ink: '#451a03', accent: '#92400e', font: "Georgia,'Times New Roman',serif", seal: '🛡️' },
  { id: 'futuristica', icon: '🛸', label: 'Futuristica', paper: 'linear-gradient(160deg,#0f172a,#164e63)', ink: '#a5f3fc', accent: '#22d3ee', font: "'Segoe UI',system-ui,sans-serif", seal: '◉' },
  { id: 'gotica', icon: '🦇', label: 'Gotica', paper: 'linear-gradient(160deg,#1c1917,#44403c)', ink: '#e7e5e4', accent: '#a8a29e', font: "Georgia,'Times New Roman',serif", seal: '🦇' },
  { id: 'western', icon: '🤠', label: 'Western', paper: 'linear-gradient(160deg,#fef9c3,#fde68a)', ink: '#713f12', accent: '#b45309', font: "'Courier New',monospace", seal: '★' },
  { id: 'spaziale', icon: '🚀', label: 'Spaziale', paper: 'linear-gradient(160deg,#1e1b4b,#0c4a6e)', ink: '#e0e7ff', accent: '#818cf8', font: "'Segoe UI',system-ui,sans-serif", seal: '🚀' },
  { id: 'fiume', icon: '🌊', label: 'Fiume', paper: 'linear-gradient(160deg,#ecfeff,#cffafe)', ink: '#164e63', accent: '#0891b2', font: "Georgia,serif", seal: '🌊' }
];
function styleById(id) { return RIVER_LETTER_STYLES.find(s => s.id === id) || RIVER_LETTER_STYLES[0]; }
function b64encode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64decode(str) {
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
export function encodeRiverLetter({ style, text, hearts }) {
  return 'rs-letter:' + b64encode({ s: styleById(style).id, t: String(text || '').slice(0, 2000), h: Math.max(0, Math.min(9, hearts | 0)) });
}
export function decodeRiverLetter(body) {
  const raw = String(body || '');
  if (!raw.startsWith('rs-letter:')) return null;
  try { const d = b64decode(raw.slice(10)); return { style: styleById(d.s), text: String(d.t || ''), hearts: Math.max(0, Math.min(9, d.h | 0)) }; }
  catch { return null; }
}
export function encodeHeartGame(game) { return 'rs-heartgame:' + b64encode(game); }
export function decodeHeartGame(body) {
  const raw = String(body || '');
  if (!raw.startsWith('rs-heartgame:')) return null;
  try { return b64decode(raw.slice(13)); } catch { return null; }
}
export function isRiverLetterMessage(body) { return Boolean(decodeRiverLetter(body) || decodeHeartGame(body)); }
export function riverLetterPlainText(body) { const l = decodeRiverLetter(body); return l ? l.text : ''; }

function Seal({ style, size = 54 }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', background: style.accent, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.44, boxShadow: '0 4px 14px rgba(0,0,0,.35), inset 0 0 0 3px rgba(255,255,255,.35)', animation: 'rsLetterSeal 1.6s ease-in-out infinite' }}>{style.seal}</span>
  );
}
const letterCss = '@keyframes rsLetterSeal{0%,100%{transform:scale(1) rotate(-3deg)}50%{transform:scale(1.08) rotate(3deg)}}@keyframes rsLetterOpen{from{opacity:0;transform:translateY(14px) scale(.96)}to{opacity:1;transform:none}}@keyframes rsHeartFloat{0%{transform:translateY(6px);opacity:0}30%{opacity:1}100%{transform:translateY(-26px);opacity:0}}';

export function RiverLetterComposer({ onSend, busy }) {
  const [styleId, setStyleId] = useState('amore');
  const [text, setText] = useState('');
  const [hearts, setHearts] = useState(3);
  const style = styleById(styleId);
  return (
    <div>
      <style>{letterCss}</style>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {RIVER_LETTER_STYLES.map(s => (
          <button key={s.id} type="button" onClick={() => setStyleId(s.id)} aria-pressed={styleId === s.id}
            className={'rounded-full border px-2.5 py-1.5 text-xs font-bold ' + (styleId === s.id ? 'border-rose-600 bg-rose-100 text-rose-950' : 'border-slate-200 bg-white text-slate-700')}>
            {s.icon} {s.label}
          </button>
        ))}
      </div>
      <div className="relative overflow-hidden rounded-2xl border p-4 shadow-inner" style={{ background: style.paper, color: style.ink, borderColor: style.accent }}>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest" style={{ color: style.accent }}>{style.icon} Lettera {style.label}</span>
          <Seal style={style} size={40} />
        </div>
        <p className="min-h-[72px] whitespace-pre-wrap break-words text-lg leading-relaxed" style={{ fontFamily: style.font }}>
          {text || 'Scrivi qui sotto: la lettera si compila sullo schermo…'}
        </p>
        <div className="mt-1 text-base" aria-hidden="true">{'❤️'.repeat(hearts)}</div>
        <div className="mt-1 text-right text-[10px] font-bold opacity-70">SpaceSignals by RiverSpend</div>
      </div>
      <textarea value={text} onChange={e => setText(e.target.value.slice(0, 2000))} rows={3} maxLength={2000}
        placeholder="Scrivi la tua lettera…" aria-label="Testo della lettera"
        className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900" />
      <label className="mt-2 flex items-center gap-2 text-xs font-bold text-slate-600">
        Cuori
        <input type="range" min="0" max="9" value={hearts} onChange={e => setHearts(Number(e.target.value))} className="flex-1" aria-label="Numero di cuori" />
        <span>{hearts} ❤️</span>
      </label>
      <button type="button" disabled={!text.trim() || busy}
        onClick={() => { onSend(encodeRiverLetter({ style: styleId, text: text.trim(), hearts })); setText(''); }}
        className="mt-3 w-full rounded-xl bg-rose-600 px-4 py-3 font-black text-white disabled:opacity-40">
        💌 Invia lettera {style.label}
      </button>
    </div>
  );
}

function trisWinner(board) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a,b,c] of lines) if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  return board.every(Boolean) ? 'draw' : '';
}

export function RiverLetterMessage({ body, mine, onReply, onSendGame }) {
  const [opened, setOpened] = useState(Boolean(mine));
  const [challenge, setChallenge] = useState(null);
  const timerRef = useRef(null);
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);
  const letter = decodeRiverLetter(body);
  const game = decodeHeartGame(body);

  if (game) {
    if (game.type === 'heart') {
      return (
        <div className="px-2 py-2 text-center">
          <style>{letterCss}</style>
          <div className="text-5xl" style={{ animation: 'rsLetterSeal 1.2s ease-in-out infinite' }}>❤️</div>
          <div className="mt-1 text-sm font-black">Scambio cuori · {game.count || 1}</div>
          {!mine && <button type="button" onClick={() => onSendGame(encodeHeartGame({ type: 'heart', count: (game.count || 1) + 1 }))} className="mt-2 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white">❤️ Rimanda un cuore</button>}
        </div>
      );
    }
    if (game.type === 'challenge') {
      const start = () => {
        setChallenge({ taps: 0, left: 10 });
        timerRef.current = setInterval(() => setChallenge(prev => {
          if (!prev) return prev;
          if (prev.left <= 1) { clearInterval(timerRef.current); return { ...prev, left: 0 }; }
          return { ...prev, left: prev.left - 1 };
        }), 1000);
      };
      return (
        <div className="px-2 py-2 text-center">
          <div className="text-4xl">💓</div>
          <div className="mt-1 text-sm font-black">Sfida cuori: {game.score} tocchi in 10 secondi</div>
          {!mine && !challenge && <button type="button" onClick={start} className="mt-2 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white">▶️ Prova a batterlo</button>}
          {challenge && challenge.left > 0 && <button type="button" onClick={() => setChallenge(p => ({ ...p, taps: p.taps + 1 }))} className="mt-2 rounded-full bg-rose-100 px-5 py-3 text-3xl">❤️ {challenge.taps} · {challenge.left}s</button>}
          {challenge && challenge.left === 0 && <button type="button" onClick={() => { onSendGame(encodeHeartGame({ type: 'challenge', score: challenge.taps })); setChallenge(null); }} className="mt-2 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white">Invia il tuo punteggio: {challenge.taps}</button>}
        </div>
      );
    }
    if (game.type === 'tris') {
      const board = Array.isArray(game.board) && game.board.length === 9 ? game.board : Array(9).fill('');
      const winner = trisWinner(board);
      const myMark = game.turn === 'wave' ? '🌊' : '❤️';
      return (
        <div className="px-2 py-2 text-center">
          <div className="text-sm font-black">🎲 Tris del Fiume ❤️ contro 🌊</div>
          <div className="mx-auto mt-2 grid w-[168px] grid-cols-3 gap-1.5">
            {board.map((cell, i) => (
              <button key={i} type="button" disabled={Boolean(cell || winner || mine)} aria-label={'Casella ' + (i + 1)}
                onClick={() => { const next = board.slice(); next[i] = game.turn === 'wave' ? 'wave' : 'heart'; onSendGame(encodeHeartGame({ type: 'tris', board: next, turn: game.turn === 'wave' ? 'heart' : 'wave' })); }}
                className="flex h-12 items-center justify-center rounded-xl bg-black/10 text-2xl disabled:opacity-80">
                {cell === 'heart' ? '❤️' : cell === 'wave' ? '🌊' : ''}
              </button>
            ))}
          </div>
          <div className="mt-2 text-xs font-bold opacity-80">
            {winner === 'draw' ? 'Pareggio! 🤝' : winner ? ('Ha vinto ' + (winner === 'heart' ? '❤️' : '🌊') + ' 🎉') : mine ? 'Aspetta la mossa dell’altro…' : ('Tocca a te: giochi ' + myMark)}
          </div>
          {winner && !mine && <button type="button" onClick={() => onSendGame(encodeHeartGame({ type: 'tris', board: Array(9).fill(''), turn: 'heart' }))} className="mt-2 rounded-full bg-teal-700 px-3 py-1.5 text-xs font-bold text-white">🔁 Rivincita</button>}
        </div>
      );
    }
    return <p className="px-2 py-2 text-sm">🎲 Gioco SpaceSignals by RiverSpend</p>;
  }

  if (!letter) return null;
  const { style } = letter;
  if (!opened) {
    return (
      <div className="px-2 py-2 text-center">
        <style>{letterCss}</style>
        <button type="button" onClick={() => setOpened(true)} className="w-full rounded-2xl border p-5 shadow" style={{ background: style.paper, color: style.ink, borderColor: style.accent }} aria-label={'Apri la lettera ' + style.label}>
          <Seal style={style} />
          <div className="mt-2 font-black">{style.icon} Lettera {style.label} sigillata</div>
          <div className="text-xs font-bold opacity-75">Tocca il sigillo per aprirla · SpaceSignals by RiverSpend</div>
        </button>
      </div>
    );
  }
  return (
    <div className="px-1 py-1">
      <style>{letterCss}</style>
      <div className="relative overflow-hidden rounded-2xl border p-4" style={{ background: style.paper, color: style.ink, borderColor: style.accent, animation: 'rsLetterOpen .45s ease both' }}>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest" style={{ color: style.accent }}>{style.icon} Lettera {style.label}</span>
          <Seal style={style} size={38} />
        </div>
        <p className="whitespace-pre-wrap break-words text-lg leading-relaxed" style={{ fontFamily: style.font }}>{letter.text}</p>
        {letter.hearts > 0 && <div className="mt-1 text-base" aria-hidden="true">{'❤️'.repeat(letter.hearts)}</div>}
        <div className="mt-1 text-right text-[10px] font-bold opacity-70">SpaceSignals by RiverSpend</div>
      </div>
      {!mine && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" onClick={onReply} className="rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white">💌 Rispondi con una lettera</button>
          <button type="button" onClick={() => onSendGame(encodeHeartGame({ type: 'heart', count: 1 }))} className="rounded-full bg-black/10 px-3 py-1.5 text-xs font-bold">❤️ Scambia un cuore</button>
          <button type="button" onClick={() => onSendGame(encodeHeartGame({ type: 'tris', board: Array(9).fill(''), turn: 'heart' }))} className="rounded-full bg-black/10 px-3 py-1.5 text-xs font-bold">🎲 Gioca insieme</button>
          <button type="button" onClick={() => onSendGame(encodeHeartGame({ type: 'challenge', score: 0 }))} className="rounded-full bg-black/10 px-3 py-1.5 text-xs font-bold">💓 Sfida cuori</button>
        </div>
      )}
    </div>
  );
}
