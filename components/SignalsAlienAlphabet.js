import { useEffect, useMemo, useState } from "react";

// Alfabeto Alieno originale SpaceSignals by RiverSpend.
// Simboli disegnati da zero in SVG: nessun asset esterno, nessuna copia.
export const ALIEN_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?'-";
const ALIEN_NAMES = [
  "Aelora","Bixan","Cyrune","Dhalo","Eskai","Fiorin","Galthea","Hynor","Iskara","Jolune",
  "Kairon","Lythia","Mirel","Nyxara","Orvane","Pyralis","Qintar","Rhuven","Sylune","Thalor",
  "Umbria","Vexora","Wylune","Xandor","Ylora","Zefira","Nul","Unar","Dovek","Trelian",
  "Quarun","Pentha","Sevora","Hextal","Orbin","Novara","Zyph","Koma","Exora","Qyra","Apostra","Tralune"
];
export const ALIEN_QUICK_PHRASES = [
  "Messaggio dallo spazio",
  "Pace dal Fiume",
  "Ti vedo tra le stelle",
  "Arrivo in pace",
  "Segnale ricevuto",
  "RiverSpend ovunque"
];

export function normalizeAlienText(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9 .,!?'-]/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, 280);
}
export function encodeAlienText(value) {
  const text = normalizeAlienText(value);
  return "👽 Messaggio dallo spazio · SpaceSignals by RiverSpend\n" +
    Array.from(text).map(ch => ch === " " ? "⟦␣⟧" : "⟦" + ch + "⟧").join("") +
    "\nTocca Traduci in SpaceSignals per leggerlo.";
}
export function decodeAlienText(value) {
  const tokens = String(value || "").match(/⟦(.?)⟧/g) || [];
  if (!tokens.length) return "";
  return tokens.map(t => t.slice(1, -1) === "␣" ? " " : t.slice(1, -1)).join("").trim();
}
export function isAlienMessage(body, metadata) {
  return metadata?.kind === "alien_alphabet" || String(body || "").includes("Messaggio dallo spazio · SpaceSignals by RiverSpend");
}

export function AlienGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const hue = 150 + (idx * 47) % 190;
  const spokes = 3 + (idx % 5);
  const dots = 1 + (idx % 4);
  const ring = idx % 3;
  const angle = (idx * 37) % 360;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Simbolo alieno " + char} style={{ display: "block" }}>
      <circle cx="32" cy="32" r="29" fill={active ? "#164e63" : "#07111f"} stroke={"hsl(" + hue + " 90% 65%)"} strokeWidth="2" />
      {ring !== 1 && <circle cx="32" cy="32" r={ring === 0 ? 21 : 15} fill="none" stroke={"hsl(" + hue + " 85% 72%)"} strokeWidth="1.6" strokeDasharray={ring === 2 ? "4 5" : "none"} />}
      <g transform={"rotate(" + angle + " 32 32)"} stroke={"hsl(" + ((hue + 70) % 360) + " 95% 72%)"} strokeWidth="2.4" strokeLinecap="round">
        {Array.from({ length: spokes }).map((_, i) => {
          const a = (Math.PI * 2 * i) / spokes;
          const r1 = 7 + (idx % 4) * 2;
          const r2 = 19 + ((idx + i) % 3) * 3;
          return <line key={i} x1={32 + Math.cos(a) * r1} y1={32 + Math.sin(a) * r1} x2={32 + Math.cos(a) * r2} y2={32 + Math.sin(a) * r2} />;
        })}
      </g>
      {idx % 2 === 0
        ? <path d={"M32 " + (18 + idx % 7) + " L" + (43 - idx % 5) + " 42 L" + (21 + idx % 5) + " 42 Z"} fill="none" stroke="#fde68a" strokeWidth="2" strokeLinejoin="round" />
        : <path d={"M18 40 Q32 " + (14 + idx % 10) + " 46 40"} fill="none" stroke="#fde68a" strokeWidth="2.4" strokeLinecap="round" />}
      {Array.from({ length: dots }).map((_, i) => (
        <circle key={i} cx={20 + i * 8 + (idx % 3)} cy={50 - (i % 2) * 4} r="2.2" fill="#a7f3d0" />
      ))}
      <circle cx="32" cy="32" r="3.4" fill="#ecfeff" />
    </svg>
  );
}

export function AlienTextPreview({ text, size = 38 }) {
  const clean = normalizeAlienText(text);
  if (!clean) return <p className="text-xs text-cyan-100/60">Scrivi un messaggio: i simboli alieni appariranno qui.</p>;
  return <div className="flex flex-wrap items-center gap-1.5" aria-label={"Messaggio alieno: " + clean}>
    {Array.from(clean).map((ch, i) => ch === " "
      ? <span key={i} className="w-4" />
      : <span key={i} title={ch + " · " + ALIEN_NAMES[ALIEN_CHARS.indexOf(ch)]}><AlienGlyph char={ch} size={size} /></span>)}
  </div>;
}

export function AlienMessage({ body }) {
  const [translated, setTranslated] = useState(false);
  const plain = decodeAlienText(body);
  return <div className="rounded-2xl border border-cyan-300/40 bg-[#07111f] p-3 text-cyan-50">
    <div className="mb-2 text-[10px] font-black tracking-widest text-cyan-200">👽 MESSAGGIO DALLO SPAZIO</div>
    <AlienTextPreview text={plain} size={34} />
    {translated && <p className="mt-3 rounded-xl bg-cyan-950/80 p-3 text-sm font-bold text-white">{plain || "Segnale non leggibile"}</p>}
    <button type="button" onClick={() => setTranslated(v => !v)} className="mt-3 rounded-full bg-cyan-300 px-4 py-2 text-xs font-black text-slate-950">
      {translated ? "Nascondi traduzione" : "Traduci"}
    </button>
    <div className="mt-2 text-[10px] font-semibold text-cyan-100/60">Alfabeto Alieno originale · SpaceSignals by RiverSpend</div>
  </div>;
}

export default function SignalsAlienAlphabet({ onSendAlien, canSend = false }) {
  const [text, setText] = useState("Messaggio dallo spazio");
  const [selected, setSelected] = useState("A");
  const [favorites, setFavorites] = useState([]);
  const [notice, setNotice] = useState("");
  const clean = useMemo(() => normalizeAlienText(text), [text]);

  useEffect(() => {
    try { setFavorites(JSON.parse(window.localStorage.getItem("signals-alien-favorites-v1") || "[]")); } catch {}
  }, []);
  const saveFavorites = next => {
    setFavorites(next);
    try { window.localStorage.setItem("signals-alien-favorites-v1", JSON.stringify(next)); } catch {}
  };
  const playTone = char => {
    setSelected(char);
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = 420 + idx * 23;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.42);
      osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.45);
      osc.onended = () => ctx.close?.();
    } catch {}
  };
  const copyAlien = async () => {
    try { await navigator.clipboard.writeText(encodeAlienText(clean)); setNotice("Messaggio alieno copiato."); }
    catch { setNotice("Copia non riuscita su questo browser."); }
  };

  return <div className="space-y-4">
    <div className="rounded-2xl border border-cyan-300/40 bg-[radial-gradient(circle_at_top,#164e63,#07111f_65%)] p-4">
      <div className="text-4xl">👽 🛸 ✨</div>
      <h4 className="mt-2 text-lg font-black text-cyan-100">Alfabeto Alieno SpaceSignals</h4>
      <p className="mt-1 text-xs leading-relaxed text-cyan-50/75">Simboli originali disegnati per SpaceSignals by RiverSpend. Tocca un simbolo per sentirne il segnale, scrivi in italiano e invia il messaggio dallo spazio nella chat aperta: chi riceve può toccare «Traduci».</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ALIEN_QUICK_PHRASES.map(phrase => <button key={phrase} type="button" onClick={() => setText(phrase)} className="rounded-full border border-cyan-200/40 bg-cyan-950/70 px-3 py-1.5 text-xs font-bold text-cyan-50">{phrase}</button>)}
      </div>
    </div>

    <div className="rounded-2xl border border-cyan-300/30 bg-[#07111f] p-4">
      <label className="text-xs font-black tracking-widest text-cyan-200">TRADUTTORE · ITALIANO → ALIENO</label>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={3} maxLength={280} placeholder="Scrivi il tuo messaggio dallo spazio…" className="mt-2 w-full rounded-xl border border-cyan-300/30 bg-slate-950 p-3 text-sm text-white placeholder:text-cyan-100/40" />
      <div className="mt-3 rounded-xl bg-black/30 p-3"><AlienTextPreview text={clean} /></div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!clean} onClick={copyAlien} className="rounded-xl border border-cyan-200/50 px-4 py-2.5 text-sm font-black text-cyan-50 disabled:opacity-40">Copia simboli</button>
        <button type="button" disabled={!clean || !canSend} onClick={() => onSendAlien?.(clean)} className="rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-black text-slate-950 disabled:opacity-40">👽 Invia in chat</button>
        <button type="button" disabled={!clean} onClick={() => saveFavorites(Array.from(new Set([clean, ...favorites])).slice(0, 12))} className="rounded-xl border border-amber-200/50 px-4 py-2.5 text-sm font-black text-amber-100 disabled:opacity-40">⭐ Preferito</button>
      </div>
      {!canSend && <p className="mt-2 text-[11px] text-amber-200">Apri prima una chat SpaceSignals per inviare il messaggio alieno. Puoi comunque tradurre e copiarlo.</p>}
      {notice && <p role="status" className="mt-2 text-xs font-bold text-emerald-200">{notice}</p>}
      {favorites.length > 0 && <div className="mt-4"><div className="text-[10px] font-black tracking-widest text-amber-200">FRASI PREFERITE</div><div className="mt-2 flex flex-wrap gap-2">{favorites.map(f => <button key={f} type="button" onClick={() => setText(f)} className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-slate-950">⭐ {f}</button>)}</div></div>}
    </div>

    <div className="rounded-2xl border border-cyan-300/30 bg-[#07111f] p-4">
      <div className="flex items-center justify-between gap-3">
        <div><div className="text-[10px] font-black tracking-widest text-cyan-200">TABELLA DEI SEGNALI</div><div className="mt-1 text-sm font-black text-white">{selected} · {ALIEN_NAMES[ALIEN_CHARS.indexOf(selected)]}</div></div>
        <AlienGlyph char={selected} size={58} active />
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-7">
        {Array.from(ALIEN_CHARS).map((ch, i) => (
          <button key={ch} type="button" onClick={() => { playTone(ch); setText(v => (normalizeAlienText(v) + ch).slice(0, 280)); }} className={"rounded-xl border p-1.5 text-center " + (selected === ch ? "border-cyan-200 bg-cyan-900" : "border-white/10 bg-black/25")} aria-label={"Simbolo " + ch + " " + ALIEN_NAMES[i]}>
            <span className="flex justify-center"><AlienGlyph char={ch} size={38} active={selected === ch} /></span>
            <span className="mt-1 block text-[10px] font-black text-cyan-50">{ch}</span>
            <span className="block truncate text-[8px] text-cyan-100/55">{ALIEN_NAMES[i]}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-[10px] font-bold tracking-widest text-cyan-100/50">ALFABETO ALIENO ORIGINALE · SPACESIGNALS BY RIVERSPEND</p>
    </div>
  </div>;
}
