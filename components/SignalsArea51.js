import { useEffect, useState } from "react";

const modules = [
  { id: "compass", title: "Bussola & punti cardinali", tag: "ORIENTAMENTO", icon: "🧭", art: "from-emerald-950 via-[#536b42] to-slate-950", desc: "Nord, Sud, Est, Ovest e direzione in gradi." },
  { id: "gps", title: "GPS & posizione", tag: "LOCALIZZAZIONE", icon: "🛰️", art: "from-slate-950 via-blue-950 to-emerald-950", desc: "Coordinate e posizione solo quando scegli di condividerle." },
  { id: "maps", title: "Carte topografiche", tag: "CARTOGRAFIA", icon: "🗺️", art: "from-[#526b3d] via-[#9a9b63] to-[#263b2a]", desc: "Esplora il territorio, rilievi e mappe di base." },
  { id: "recon", title: "Ricognizione civile", tag: "OSSERVAZIONE", icon: "🔭", art: "from-[#263b2a] via-[#69764a] to-[#111c16]", desc: "Annotazioni e segnalazioni ambientali geolocalizzate." },
  { id: "nbcr", title: "Allerta NBCR", tag: "SICUREZZA CIVILE", icon: "☢️", art: "from-red-950 via-[#5a2020] to-slate-950", desc: "Nucleare, biologico, chimico e radiologico: segnalazioni e indicazioni di sicurezza." },
  { id: "alerts", title: "Centro allarmi", tag: "EMERGENZE", icon: "🚨", art: "from-[#450b0b] via-red-800 to-[#160b0b]", desc: "Contatti, checklist e avvisi con stato di verifica." },
  { id: "enigma", title: "ENIGMA", tag: "MESSAGGI CIFRATI", icon: "🔐", art: "from-stone-950 via-[#66502b] to-[#1b1710]", desc: "Apri il comparto ENIGMA già presente in Signals." },
  { id: "morse", title: "Codice Morse", tag: "SEGNALI", icon: "〰️", art: "from-slate-950 via-slate-700 to-black", desc: "Conversione testo, punti, linee e segnale audio." },
  { id: "nato", title: "Alfabeto NATO", tag: "FONETICA", icon: "🔠", art: "from-[#233b2a] via-[#65724b] to-[#151e17]", desc: "Alfabeto fonetico internazionale e pronuncia." },
  { id: "radio", title: "Walkie-talkie", tag: "COMUNICAZIONE", icon: "📻", art: "from-[#17251c] via-[#4c5b43] to-[#101510]", desc: "Push-to-talk per messaggi vocali; radio live da integrare." },
  { id: "crop", title: "Crop Circles · Segnali dallo Spazio", tag: "CODICI COSMICI", icon: "🛸", art: "from-[#10152f] via-[#334b69] to-[#080d18]", desc: "Crea e decodifica messaggi con cerchi e simboli: un linguaggio extraterrestre creativo da inviare in chat." },
  { id: "alien", title: "Alfabeti Galattici", tag: "LINGUAGGI COSMICI", icon: "👽", art: "from-[#10152f] via-[#285b63] to-[#080d18]", desc: "Tre scritture spaziali originali, traduzione A–Z e numeri da 0 a 1000." },
  { id: "universe", title: "Atlante dell’Universo", tag: "GALASSIE & COSTELLAZIONI", icon: "🌌", art: "from-[#10152f] via-[#3b2864] to-[#080d18]", desc: "Esplora Andromeda, Orione, Sagittario, pianeti, stelle e comete." },
  { id: "alienworld", title: "Mondi Alieni · Universo RiverSpace", tag: "ESPLORAZIONE SCI-FI", icon: "🪐", art: "from-[#071b36] via-[#174d68] to-[#241447]", desc: "Visita pianeti immaginari, civiltà, biomi, lingue e archivi di segnali extraterrestri." }
];


function AlienWorldExplorer() {
  const worlds = [
    { id:"aqua", name:"Aqualis", sector:"Settore Nereide · 04", type:"Oceano globale", color:"#38bdf8", icon:"🌊", moons:3, climate:"Mari profondi, isole sospese e tempeste luminose", life:"Arcipelaghi bioluminescenti e creature abissali immaginarie", people:"Nerei", greeting:"Aru’ma vel", signal:"⟆◡∿◎", story:"Gli abitanti dei Nerei comunicano con sequenze di luce riflesse sull’acqua. La loro città più antica è costruita attorno a una sorgente di luce blu." },
    { id:"ember", name:"Emberion", sector:"Settore Helios · 12", type:"Deserto vulcanico", color:"#fb923c", icon:"🌋", moons:2, climate:"Dune di vetro, canyon rossi e aurore di cenere", life:"Foreste minerali e organismi resistenti al calore", people:"Ember", greeting:"Sha’kor en", signal:"Ͻ◜≋ϙ", story:"La civiltà Ember custodisce archivi di memoria dentro cristalli termici. Ogni cristallo racconta una generazione." },
    { id:"verdant", name:"Verdantia", sector:"Settore Sylva · 08", type:"Foresta vivente", color:"#86efac", icon:"🌿", moons:1, climate:"Giungle verticali, laghi sospesi e piogge tiepide", life:"Reti vegetali luminescenti e fauna immaginaria simbiotica", people:"Sylvani", greeting:"Eli’ora", signal:"ʚ⌒⋒∪", story:"I Sylvani considerano il pianeta una grande rete vivente. Le loro abitazioni crescono lentamente e cambiano forma con le stagioni." },
    { id:"crystal", name:"Crysalon", sector:"Settore Polaris · 21", type:"Pianeta cristallino", color:"#c4b5fd", icon:"💎", moons:5, climate:"Pianure di quarzo, montagne trasparenti e cieli viola", life:"Forme di vita minerali immaginarie che vibrano con il vento", people:"Cryon", greeting:"Oru’nai", signal:"◎ϙ◉∺", story:"I Cryon registrano la storia attraverso vibrazioni. Le loro biblioteche sono cattedrali di cristallo che risuonano al passaggio delle stelle." },
    { id:"umbra", name:"Umbra IX", sector:"Settore Noctis · 31", type:"Mondo crepuscolare", color:"#a5b4fc", icon:"🌘", moons:4, climate:"Notte permanente, aurore e laghi scuri", life:"Specie immaginarie adattate alla luce stellare", people:"Umbri", greeting:"Nox’ira", signal:"⋈⋉⋊⊙", story:"Gli Umbri navigano usando mappe sonore. Per loro ogni stella ha una voce e ogni rotta è una melodia." }
  ];
  const [selected,setSelected]=useState("aqua");
  const [tab,setTab]=useState("world");
  const [transmission,setTransmission]=useState("");
  const world=worlds.find(w=>w.id===selected)||worlds[0];
  return <div className="space-y-4 rounded-2xl border border-cyan-200/25 bg-[#071426] p-3 sm:p-5">
    <div className="overflow-hidden rounded-2xl border border-cyan-200/20 bg-[radial-gradient(ellipse_at_50%_25%,#164e63_0%,#172554_42%,#080d18_78%)] p-5 text-center">
      <div className="text-[10px] font-black tracking-[.35em] text-cyan-200">RIVERSPACE · GALACTIC EXPLORER</div>
      <div className="my-3 text-6xl">🛸</div><h4 className="text-2xl font-black text-white">ARCHIVIO DEI MONDI</h4>
      <p className="mt-2 text-xs text-cyan-100/70">Un universo narrativo di fantasia: pianeti, popoli, lingue e segnali creati per RiverSpaceSignals.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2"><span className="rounded-full border border-cyan-200/30 bg-black/20 px-3 py-1 text-[10px] text-cyan-100">5 mondi catalogati</span><span className="rounded-full border border-cyan-200/30 bg-black/20 px-3 py-1 text-[10px] text-cyan-100">5 civiltà immaginarie</span><span className="rounded-full border border-cyan-200/30 bg-black/20 px-3 py-1 text-[10px] text-cyan-100">Archivio beta</span></div>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{worlds.map(w=><button key={w.id} type="button" onClick={()=>{setSelected(w.id);setTab("world");}} className={"rounded-xl border p-3 text-left "+(selected===w.id?"border-cyan-200 bg-cyan-200/15":"border-white/10 bg-white/5")}><div className="text-2xl">{w.icon}</div><div className="mt-1 text-xs font-black text-white">{w.name}</div><div className="mt-1 text-[9px] text-cyan-100/60">{w.type}</div></button>)}</div>
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d1d35]">
      <div className="p-4" style={{background:"radial-gradient(circle at 75% 30%, "+world.color+"55, transparent 38%),linear-gradient(130deg,#102b4b,#11152d)"}}>
        <div className="flex items-center justify-between gap-3"><span className="text-[10px] font-black tracking-widest text-cyan-100">{world.sector}</span><span className="rounded-full border border-white/20 px-2 py-1 text-[9px] text-white/80">{world.moons} lune</span></div>
        <div className="flex items-center gap-4 py-5"><div className="grid h-24 w-24 shrink-0 place-items-center rounded-full text-5xl shadow-[0_0_40px_var(--planet-glow)]" style={{background:"radial-gradient(circle at 30% 25%,"+world.color+",#172554 75%)",boxShadow:"0 0 42px "+world.color+"66"}}>{world.icon}</div><div><h5 className="text-2xl font-black text-white">{world.name}</h5><p className="mt-1 text-xs text-cyan-100/75">{world.type}</p><p className="mt-2 text-[10px] text-white/60">Popolo: {world.people}</p></div></div>
      </div>
      <div className="flex gap-2 border-b border-white/10 p-2">{[["world","Pianeta"],["culture","Civiltà"],["signal","Segnale"]].map(([id,label])=><button key={id} onClick={()=>setTab(id)} className={"rounded-full px-3 py-2 text-[11px] font-bold "+(tab===id?"bg-cyan-200 text-slate-950":"bg-white/5 text-white")}>{label}</button>)}</div>
      <div className="min-h-36 p-4 text-sm leading-relaxed text-cyan-50/80">
        {tab==="world"&&<><div className="font-bold text-white">Clima e biomi</div><p className="mt-2">{world.climate}</p><div className="mt-4 font-bold text-white">Forme di vita</div><p className="mt-2">{world.life}</p></>}
        {tab==="culture"&&<><div className="font-bold text-white">La civiltà {world.people}</div><p className="mt-2">{world.story}</p><div className="mt-4 text-xs text-cyan-200">Saluto tradizionale: <strong>{world.greeting}</strong></div></>}
        {tab==="signal"&&<><div className="font-bold text-white">Firma di trasmissione</div><div className="my-3 rounded-xl border border-cyan-200/20 bg-black/30 p-4 text-center text-3xl tracking-[.3em]" style={{color:world.color}}>{world.signal}</div><p className="text-xs">Codice narrativo associato al mondo {world.name}. Non è un segnale astronomico reale.</p><button type="button" onClick={()=>setTransmission(world.name+" · "+world.greeting+" · "+world.signal)} className="mt-3 w-full rounded-lg bg-cyan-200 px-4 py-3 text-xs font-black text-slate-950">Prepara segnale per la chat</button>{transmission&&<div className="mt-2 break-words rounded-lg bg-black/30 p-3 text-xs text-cyan-100">{transmission}</div>}</>}
      </div>
    </div>
    <p className="text-[10px] leading-relaxed text-cyan-100/50">Tutti i pianeti, popoli, saluti e segnali di questo archivio sono creazioni narrative RiverSpace. Non rappresentano scoperte o contatti extraterrestri verificati.</p>
  </div>;
}

function CompassRose({ degrees }) {
  return <div className="relative mx-auto grid h-44 w-44 place-items-center rounded-full border-[7px] border-[#d4b34f] bg-[radial-gradient(circle,#e5e7d4_0%,#879477_54%,#263b2a_56%,#17231a_100%)] shadow-[0_0_0_5px_#111827,0_0_24px_#d4b34f66]">
    {["N","E","S","O"].map((p,i)=><span key={p} className="absolute text-sm font-black text-slate-950" style={{top:i===0?"8px":i===2?"auto":"50%",bottom:i===2?"8px":"auto",left:i===3?"8px":i===1?"auto":"50%",right:i===1?"8px":"auto",transform:"translate(-50%,-50%)"}}>{p}</span>)}
    <div className="absolute h-[118px] w-[3px] rounded-full bg-slate-900" style={{transform:"rotate("+degrees+"deg)"}} />
    <div className="absolute h-0 w-0 border-x-[9px] border-x-transparent border-b-[52px] border-b-red-600" style={{transform:"rotate("+degrees+"deg) translateY(-25px)"}} />
    <div className="z-10 h-4 w-4 rounded-full border-2 border-amber-200 bg-slate-900" />
  </div>;
}

export default function SignalsArea51({ open, onClose, onOpenFieldTools, onOpenEnigma, onPrepareMessage }) {
  const [section, setSection] = useState("home");
  const [heading, setHeading] = useState(null);
  const [coords, setCoords] = useState(null);
  const [gpsError, setGpsError] = useState("");
  const [reportType, setReportType] = useState("Sospetto evento NBCR");
  const [reportText, setReportText] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const [alarmConfirmed, setAlarmConfirmed] = useState(false);
  const [cropText, setCropText] = useState("");
  const [cropMode, setCropMode] = useState("encode");
  const [alienText, setAlienText] = useState("");
  const [alienMode, setAlienMode] = useState("encode");
  const [alienScript, setAlienScript] = useState("river");

  useEffect(() => {
    if (!open) { setSection("home"); setReportStatus(""); }
  }, [open]);

  useEffect(() => {
    if (!open || section !== "compass" || typeof window === "undefined") return;
    const handler = event => {
      const value = event.webkitCompassHeading ?? (event.alpha == null ? null : (360 - event.alpha) % 360);
      if (value != null && Number.isFinite(value)) setHeading(Math.round(value));
    };
    window.addEventListener("deviceorientationabsolute", handler, true);
    window.addEventListener("deviceorientation", handler, true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handler, true);
      window.removeEventListener("deviceorientation", handler, true);
    };
  }, [open, section]);

  if (!open) return null;
  const active = modules.find(item => item.id === section);
  const requestGps = () => {
    setGpsError("");
    if (!navigator.geolocation) { setGpsError("GPS non disponibile in questo browser."); return; }
    navigator.geolocation.getCurrentPosition(
      p => setCoords({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      e => setGpsError(e.message || "Posizione non disponibile."),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
  };
  const submitReport = e => {
    e.preventDefault();
    setReportStatus("Segnalazione preparata solo su questo dispositivo. Non è stata inviata alle autorità né verificata.");
  };
  const openFieldTab = tab => { onClose?.(); onOpenFieldTools?.(tab); };
  const alienScripts = {
    river: { name: "RiverSpace", glyphs: ["⟆","◡","Ͻ","◜","≋","∿","ʚ","⌒","ı","ʝ","⋔","∽","⋒","∾","◎","ϙ","◉","∺","∪","⋎","⋏","⋓","⋈","⋉","⋊","⊙"] },
    andromeda: { name: "Andromeda", glyphs: ["ɑ","ɓ","ƈ","ɗ","ɛ","ʄ","ɠ","ɦ","ɩ","ʝ","ƙ","ɭ","ɱ","ɳ","ɵ","ƥ","ɋ","ɾ","ʂ","ŧ","ʋ","ω","ҳ","ყ","ƶ","ʒ"] },
    orion: { name: "Orione", glyphs: ["△","◒","◓","◔","◇","◈","⊙","⊚","◌","◍","⊗","⊕","⊖","⊘","⊛","⊜","⊝","⊞","⊟","⊠","⊡","⌖","⌑","⌗","⌘","⌬"] }
  };
  const alienDigits = ["◯","∩","ϟ","Ɛ","◇","Ϭ","Ͼ","⌁","∞","Ͽ"];
  const activeScript = alienScripts[alienScript] || alienScripts.river;
  const alienToGlyph = Object.fromEntries(activeScript.glyphs.map((glyph, index) => [String.fromCharCode(65 + index), glyph]));
  const glyphToAlien = Object.fromEntries(activeScript.glyphs.map((glyph, index) => [glyph, String.fromCharCode(65 + index)]));
  const encodeAlien = value => Array.from(value.toUpperCase()).map(char => {
    const normalized = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (alienToGlyph[normalized]) return alienToGlyph[normalized];
    if (normalized >= "0" && normalized <= "9") return alienDigits[Number(normalized)];
    return normalized === " " ? "　" : normalized;
  }).join("");
  const decodeAlien = value => Array.from(value).map(char => {
    const letter = glyphToAlien[char];
    const digit = alienDigits.indexOf(char);
    return letter || (digit >= 0 ? String(digit) : char === "　" ? " " : char);
  }).join("");
  const alienResult = alienMode === "encode" ? encodeAlien(alienText) : decodeAlien(alienText);
  const cropEncoded = () => Array.from(new TextEncoder().encode(cropText)).map(byte =>
    Array.from({ length: 8 }, (_, bit) => (byte & (1 << (7 - bit))) ? "●" : "○").join("")
  ).join(" ◉ ");
  const cropDecoded = () => {
    const payload = cropText.replace(/^\s*⟡CROP1⟡\s*/i, "").trim();
    if (!payload) throw new Error("Inserisci prima un codice Crop Circles.");
    const chunks = payload.split(/\s*◉\s*/);
    if (chunks.some(chunk => !/^[○●]{8}$/.test(chunk))) throw new Error("Codice non valido: ogni cerchio deve contenere 8 simboli ○ o ●.");
    const bytes = new Uint8Array(chunks.map(chunk => chunk.split("").reduce((value, symbol) => (value << 1) | (symbol === "●" ? 1 : 0), 0)));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  };
  const cropBytes = Array.from(new TextEncoder().encode(cropText));
  const cropBits = cropBytes.flatMap(byte => Array.from({ length: 8 }, (_, bit) => (byte & (1 << (7 - bit))) ? 1 : 0));
  const cropSvgFile = () => {
    const center = 400, radius = 235;
    const marks = cropBits.map((bit, index) => {
      const angle = (index / Math.max(cropBits.length, 1)) * Math.PI * 2 - Math.PI / 2;
      const ring = Math.floor(index / 96);
      const r = radius - (ring % 4) * 34;
      const x = center + Math.cos(angle) * r;
      const y = center + Math.sin(angle) * r;
      const size = bit ? 8 : 5;
      return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${size}" fill="${bit ? "#d9f99d" : "#7dd3fc"}" stroke="#0f172a" stroke-width="2"/>`;
    }).join("");
    const petals = Array.from({length:16},(_,i)=> {
      const angle=i*Math.PI/8, x=center+Math.cos(angle)*150, y=center+Math.sin(angle)*150;
      return `<ellipse cx="${x}" cy="${y}" rx="28" ry="78" transform="rotate(${i*22.5} ${x} ${y})" fill="none" stroke="#bae6fd" stroke-width="3"/>`;
    }).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="#07111f"/><g fill="none" stroke="#64748b" stroke-width="2"><circle cx="400" cy="400" r="300"/><circle cx="400" cy="400" r="265"/><circle cx="400" cy="400" r="200"/><circle cx="400" cy="400" r="115"/><circle cx="400" cy="400" r="42"/></g><g>${petals}</g><g>${marks}</g><path d="M400 355 L412 388 L445 400 L412 412 L400 445 L388 412 L355 400 L388 388Z" fill="#fbbf24"/><text x="400" y="755" text-anchor="middle" fill="#e0f2fe" font-family="sans-serif" font-size="18" letter-spacing="5">RIVERSPACE · CROP SIGNAL</text></svg>`;
    return new File([svg], "riverspace-crop-circle.svg", { type: "image/svg+xml" });
  };
  const cropResult = (() => {
    try { return cropMode === "encode" ? "⟡CROP1⟡\n" + cropEncoded() : cropDecoded(); }
    catch (error) { return ""; }
  })();

  return <div className="fixed inset-0 z-[115] overflow-y-auto bg-[#080d0a]/95 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="area51-title">
    <div className="mx-auto max-w-5xl overflow-hidden rounded-[26px] border-[5px] border-[#d4b34f] bg-[#18241b] shadow-[0_0_0_4px_#111827,0_0_35px_#dc262655]">
      <header className="relative overflow-hidden border-b-4 border-dashed border-[#d4b34f] bg-[linear-gradient(115deg,#17251b,#43553a,#18241b)] p-4 text-white sm:p-6">
        <div className="absolute right-4 top-4 flex items-center gap-2"><span className="h-3 w-3 animate-pulse rounded-full bg-red-500 shadow-[0_0_14px_#ef4444]"/><span className="h-3 w-3 animate-pulse rounded-full bg-red-500 shadow-[0_0_14px_#ef4444] [animation-delay:300ms]"/><span className="h-3 w-3 animate-pulse rounded-full bg-red-500 shadow-[0_0_14px_#ef4444] [animation-delay:600ms]"/></div>
        <div className="text-[10px] font-black uppercase tracking-[.35em] text-amber-200">RiverSignals · Special Operations Hub</div>
        <h2 id="area51-title" className="mt-2 text-3xl font-black tracking-[.12em] text-[#f4d36d] sm:text-4xl">AREA51 <span className="text-white">· TOP SECRET</span></h2>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-emerald-50/80">Centro strumenti speciali, orientamento, comunicazioni e sicurezza civile.</p>
        <div className="mt-4 inline-flex items-center gap-2 border border-amber-300/60 bg-black/30 px-3 py-1.5 text-[10px] font-bold tracking-widest text-amber-100">⚠ ACCESSO RISERVATO · RIVERSIGNALS</div>
        <button type="button" onClick={onClose} aria-label="Chiudi Area51" className="absolute bottom-4 right-4 rounded-full border border-white/40 bg-black/30 px-4 py-2 text-sm font-bold text-white">Chiudi ×</button>
      </header>
      <div className="border-b border-amber-300/30 bg-[#111a13] px-3 py-2 text-[10px] font-bold tracking-widest text-amber-200">SELEZIONA UN COMPARTO · {modules.length} STRUMENTI</div>
      {section === "home" ? <div className="grid grid-cols-1 gap-3 bg-[linear-gradient(135deg,#1b2a1e,#111812)] p-3 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        {modules.map(item => <button key={item.id} type="button" onClick={() => {
          if (item.id === "morse" || item.id === "nato" || item.id === "radio") { openFieldTab(item.id === "radio" ? "ptt" : item.id); return; }
          if (item.id === "enigma") { onClose?.(); onOpenEnigma?.(); return; }
          setSection(item.id);
        }} className="group overflow-hidden rounded-2xl border-2 border-[#d4b34f]/80 bg-[#111812] text-left shadow-[0_5px_0_#080d0a] transition hover:-translate-y-0.5 hover:border-amber-200">
          <div className={"relative flex h-28 items-center justify-between overflow-hidden bg-gradient-to-br "+item.art+" px-4"}>
            <div className="absolute inset-0 opacity-20" style={{backgroundImage:"repeating-linear-gradient(135deg,transparent 0 12px,#d4b34f 12px 14px)"}}/>
            <span className="relative text-6xl drop-shadow-[0_5px_4px_#000]">{item.icon}</span><span className="relative max-w-[58%] text-right text-[10px] font-black tracking-[.18em] text-amber-100">{item.tag}</span>
            {item.id === "alerts" || item.id === "nbcr" ? <span className="absolute right-3 top-3 h-3 w-3 animate-pulse rounded-full bg-red-500 shadow-[0_0_16px_5px_#ef444466]"/> : null}
          </div>
          <div className="border-t border-amber-300/30 bg-[#202d22] p-3"><h3 className="text-sm font-black text-[#f4d36d]">{item.title}</h3><p className="mt-1 text-xs leading-relaxed text-emerald-50/70">{item.desc}</p><div className="mt-3 flex items-center justify-between text-[9px] font-black tracking-widest text-amber-200"><span>APRІ COMPARTO</span><span>↗</span></div></div>
        </button>)}
      </div> : <div className="min-h-[430px] bg-[#18241b] p-4 text-white sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3"><div><div className="text-[10px] font-black tracking-[.3em] text-amber-300">{active?.tag || "AREA51"}</div><h3 className="mt-1 text-xl font-black text-[#f4d36d]">{active?.title || "Centro operativo"}</h3></div><button type="button" onClick={() => setSection("home")} className="rounded-lg border border-amber-300/60 px-3 py-2 text-xs font-bold text-amber-100">← Tutti i comparti</button></div>
        {section === "compass" && <div className="grid gap-5 sm:grid-cols-2 sm:items-center"><div className="rounded-2xl border border-amber-300/40 bg-[#101810] p-5"><CompassRose degrees={heading || 0}/><div className="mt-4 text-center text-2xl font-black text-amber-200">{heading == null ? "—°" : heading+"°"} <span className="text-sm">direzione</span></div><p className="mt-2 text-center text-xs text-emerald-50/70">La bussola dipende dai sensori e dai permessi del telefono. Se non supportata, usa i punti cardinali come riferimento.</p></div><div className="rounded-2xl border border-amber-300/30 bg-[#263b2a] p-4"><h4 className="font-bold text-amber-200">Punti cardinali</h4><div className="mt-3 grid grid-cols-2 gap-2">{[["N","Nord"],["E","Est"],["S","Sud"],["O","Ovest"]].map(([a,b])=><div key={a} className="rounded-lg border border-white/15 bg-black/20 p-3"><b className="text-2xl text-amber-200">{a}</b><div className="text-xs">{b}</div></div>)}</div></div></div>}
        {section === "gps" && <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-5"><p className="text-sm text-emerald-50/80">La posizione viene letta soltanto dopo aver premuto il pulsante e concesso il permesso del browser.</p><button type="button" onClick={requestGps} className="mt-4 rounded-xl border-2 border-amber-300 bg-[#d4b34f] px-4 py-3 text-sm font-black text-slate-950">📍 Rileva la mia posizione</button>{gpsError && <p role="alert" className="mt-3 text-sm text-red-300">{gpsError}</p>}{coords && <div className="mt-4 rounded-xl bg-[#263b2a] p-4 text-sm"><div>Latitudine: <b>{coords.lat.toFixed(6)}</b></div><div>Longitudine: <b>{coords.lon.toFixed(6)}</b></div><div>Precisione stimata: ±{coords.accuracy} m</div><a className="mt-3 inline-block underline text-amber-200" href={"https://www.openstreetmap.org/?mlat="+coords.lat+"&mlon="+coords.lon+"#map=15/"+coords.lat+"/"+coords.lon} target="_blank" rel="noreferrer">Apri la mappa</a><p className="mt-2 text-[10px] text-emerald-50/60">Le coordinate restano in questa schermata: non vengono inviate automaticamente.</p></div>}</div>}
        {section === "maps" && <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4"><div className="text-5xl">⛰️ 🗺️</div><p className="mt-3 text-sm text-emerald-50/80">Apri una cartografia libera per consultare territorio, strade e sentieri. Le mappe possono richiedere connessione e non sostituiscono carte ufficiali o dispositivi di navigazione dedicati.</p><a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer" className="mt-4 inline-block rounded-xl bg-[#d4b34f] px-4 py-3 text-sm font-black text-slate-950">Apri OpenStreetMap ↗</a></div>}
        {section === "recon" && <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-bold text-amber-200">Taccuino di osservazione</h4><textarea value={reportText} onChange={e=>setReportText(e.target.value)} rows={5} placeholder="Annota condizioni ambientali, ostacoli o informazioni utili alla sicurezza…" className="mt-3 w-full rounded-xl border border-amber-300/30 bg-[#263b2a] p-3 text-sm text-white placeholder:text-emerald-100/50"/><p className="mt-2 text-[10px] text-emerald-50/60">Le note restano temporanee in questa schermata; non sono condivise.</p></div>}
        {section === "nbcr" && <div className="space-y-4"><div className="rounded-xl border-2 border-red-500 bg-red-950/40 p-4"><div className="flex items-center gap-3"><span className="text-4xl">☢️</span><div><b className="text-red-200">ATTENZIONE · NBCR</b><p className="text-xs text-red-100/80">Nucleare · Biologico · Chimico · Radiologico</p></div></div><p className="mt-3 text-xs leading-relaxed text-white/80">In caso di pericolo immediato, allontanati dalla zona solo se è sicuro farlo, evita di toccare sostanze o oggetti sospetti, segui le autorità e chiama il 112. Non avvicinarti per fotografare o verificare.</p></div><form onSubmit={submitReport} className="rounded-xl border border-amber-300/30 bg-[#101810] p-4"><label className="block text-xs font-bold text-amber-200">Tipo di segnalazione</label><select value={reportType} onChange={e=>setReportType(e.target.value)} className="mt-2 w-full rounded-lg bg-[#263b2a] p-3 text-sm text-white"><option>Sospetto evento NBCR</option><option>Odore o nube sospetta</option><option>Oggetto o materiale sospetto</option><option>Avviso ricevuto da autorità</option></select><label className="mt-3 block text-xs font-bold text-amber-200">Descrizione (senza avvicinarti)</label><textarea value={reportText} onChange={e=>setReportText(e.target.value)} rows={3} className="mt-2 w-full rounded-lg bg-[#263b2a] p-3 text-sm text-white" placeholder="Descrivi soltanto ciò che hai osservato da una posizione sicura."/><label className="mt-3 flex items-start gap-2 text-xs text-emerald-50/80"><input type="checkbox" checked={alarmConfirmed} onChange={e=>setAlarmConfirmed(e.target.checked)} className="mt-0.5"/> Ho capito che questa segnalazione non è un allarme ufficiale e non sostituisce il 112.</label><button disabled={!alarmConfirmed || !reportText.trim()} className="mt-4 rounded-lg bg-red-700 px-4 py-3 text-sm font-black text-white disabled:opacity-40">Prepara segnalazione</button>{reportStatus && <p role="status" className="mt-3 rounded-lg bg-amber-100 p-3 text-xs text-amber-950">{reportStatus}</p>}</form></div>}
        {section === "alien" && <div className="space-y-4 rounded-2xl border border-cyan-300/30 bg-[#10152f] p-4">
          <div className="text-center"><div className="text-6xl">👽</div><h4 className="mt-2 text-lg font-black text-cyan-200">RIVERSPACE · ALIEN SCRIPT</h4><p className="mt-2 text-xs leading-relaxed text-cyan-50/75">Un alfabeto originale di 26 simboli: ogni glifo corrisponde a una lettera dalla A alla Z. Puoi scrivere, tradurre e inviare messaggi galattici.</p></div>
          <div className="grid grid-cols-3 gap-2">{Object.entries(alienScripts).map(([key,script])=><button key={key} type="button" onClick={()=>setAlienScript(key)} className={"rounded-full px-2 py-2 text-[11px] font-bold "+(alienScript===key?"bg-cyan-200 text-slate-950":"bg-white/10 text-white")}>{script.name}</button>)}</div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAlienMode("encode")} className={"rounded-full px-3 py-2 text-xs font-bold " + (alienMode === "encode" ? "bg-cyan-200 text-slate-950" : "bg-white/10 text-white")}>Italiano → Alieno</button>
            <button type="button" onClick={() => setAlienMode("decode")} className={"rounded-full px-3 py-2 text-xs font-bold " + (alienMode === "decode" ? "bg-cyan-200 text-slate-950" : "bg-white/10 text-white")}>Alieno → Italiano</button>
          </div>
          <textarea value={alienText} onChange={e => setAlienText(e.target.value)} rows={3} placeholder={alienMode === "encode" ? "Scrivi qui il tuo messaggio terrestre…" : "Incolla qui il messaggio scritto in alfabeto alieno…"} className="w-full rounded-xl border border-cyan-200/30 bg-[#080d18] p-3 text-lg text-white placeholder:text-cyan-100/40"/>
          <div className="rounded-xl border border-cyan-200/20 bg-black/30 p-3">
            <div className="text-[10px] font-black tracking-widest text-cyan-200">{alienMode === "encode" ? "TRASMISSIONE ALIENA" : "TRADUZIONE TERRESTRE"}</div>
            <div className="mt-2 min-h-16 break-words rounded-lg bg-[#07111f] p-3 text-2xl leading-relaxed text-cyan-100">{alienResult || "Il messaggio apparirà qui."}</div>
            {alienMode === "encode" && alienResult && <button type="button" onClick={() => onPrepareMessage?.(alienResult)} className="mt-3 w-full rounded-xl bg-cyan-200 px-4 py-3 text-sm font-black text-slate-950">📡 Prepara messaggio alieno nella chat</button>}
            {alienMode === "decode" && alienText && <p className="mt-2 text-xs text-cyan-100/60">Le lettere non riconosciute e la punteggiatura vengono lasciate invariate.</p>}
          </div>
          <div className="rounded-xl border border-cyan-200/20 bg-black/20 p-3"><div className="mb-3 text-[10px] font-black tracking-widest text-cyan-200">DIZIONARIO · {activeScript.name.toUpperCase()} · 26 LETTERE + 10 CIFRE</div><div className="grid grid-cols-4 gap-2 sm:grid-cols-7">{activeScript.glyphs.map((glyph,index)=><div key={glyph} className="rounded-lg border border-cyan-200/15 bg-[#10152f] p-2 text-center"><div className="text-[10px] text-cyan-100/60">{String.fromCharCode(65+index)}</div><div className="text-2xl text-cyan-100">{glyph}</div></div>)}</div></div>
          <div className="rounded-xl border border-cyan-200/20 bg-black/20 p-3"><div className="mb-2 text-[10px] font-black tracking-widest text-cyan-200">NUMERI GALATTICI · 0–9</div><div className="grid grid-cols-5 gap-2">{alienDigits.map((glyph,index)=><div key={glyph} className="rounded-lg bg-[#10152f] p-2 text-center"><div className="text-[10px] text-cyan-100/60">{index}</div><div className="text-2xl text-cyan-100">{glyph}</div></div>)}</div><p className="mt-2 text-[10px] text-cyan-100/60">Da 1 a 1000: combina i glifi delle cifre in ordine decimale.</p></div>
          <p className="text-[10px] leading-relaxed text-cyan-100/60">Tre alfabeti simbolici originali RiverSpace. Non sono una cifratura di sicurezza: per la segretezza usa ENIGMA.</p>
        </div>}
        {section === "alienworld" && <AlienWorldExplorer />}
        {section === "universe" && <div className="space-y-4">
          <div className="rounded-2xl border border-violet-300/30 bg-[radial-gradient(ellipse_at_70%_35%,#604b9a_0%,#17234c_38%,#070d20_78%)] p-5"><div className="text-5xl">🌌</div><h4 className="mt-2 text-xl font-black text-violet-100">ATLANTE RIVERSPACE</h4><p className="mt-2 text-xs leading-relaxed text-violet-100/75">Una guida esplorativa a galassie, costellazioni e corpi celesti. Le descrizioni sono divulgative; l'oroscopo è solo intrattenimento.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["🌠","Galassia di Andromeda","La grande galassia a spirale vicina alla Via Lattea."],
              ["✨","Costellazione di Orione","Riconoscibile dalla cintura di tre stelle e dalle stelle brillanti."],
              ["♐","Sagittario","Costellazione zodiacale nella direzione del centro galattico."],
              ["🪐","Pianeti","Mondi rocciosi e giganti gassosi del Sistema Solare."],
              ["☄️","Comete","Corpi ghiacciati che possono sviluppare chioma e coda vicino al Sole."],
              ["⭐","Stelle","Sfere di plasma che producono energia attraverso la fusione nucleare."]
            ].map(([icon,title,desc])=><div key={title} className="rounded-xl border border-violet-200/20 bg-[#0b1429] p-4"><div className="text-3xl">{icon}</div><div className="mt-2 font-bold text-violet-100">{title}</div><p className="mt-1 text-xs leading-relaxed text-violet-100/65">{desc}</p></div>)}
          </div>
          <div className="rounded-xl border border-amber-200/20 bg-[#17182b] p-4"><div className="font-bold text-amber-200">🔮 Oroscopo stellare</div><p className="mt-2 text-xs text-amber-100/70">Sezione ludica da completare con contenuti giornalieri. Non offre previsioni scientifiche.</p></div>
        </div>}
        {section === "crop" && <div className="space-y-4 rounded-2xl border border-sky-300/30 bg-[#10152f] p-4">
          <div className="text-center"><div className="text-6xl">🛸</div><h4 className="mt-2 text-lg font-black text-sky-200">CROP CIRCLES · ALIEN MESSAGE SYSTEM</h4><p className="mt-2 text-xs leading-relaxed text-sky-50/75">Scrivi un messaggio: RiverSpaceSignals crea un mandala geometrico originale. I punti e gli anelli codificano il testo; il codice allegato consente al destinatario di decodificarlo. È un linguaggio creativo, non una ricezione aliena verificata.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCropMode("encode")} className={"rounded-full px-4 py-2 text-xs font-bold " + (cropMode === "encode" ? "bg-sky-200 text-slate-950" : "bg-white/10 text-white")}>Testo → Crop Circles</button>
            <button type="button" onClick={() => setCropMode("decode")} className={"rounded-full px-4 py-2 text-xs font-bold " + (cropMode === "decode" ? "bg-sky-200 text-slate-950" : "bg-white/10 text-white")}>Crop Circles → Testo</button>
          </div>
          <textarea value={cropText} onChange={e => setCropText(e.target.value)} rows={4} maxLength={1200} placeholder={cropMode === "encode" ? "Scrivi il messaggio da trasformare…" : "Incolla ⟡CROP1⟡ e la sequenza di cerchi…"} className="w-full rounded-xl border border-sky-200/30 bg-[#080d18] p-3 font-mono text-sm text-white placeholder:text-sky-100/40" />
          <div className="rounded-xl border border-sky-200/20 bg-black/30 p-3">
            <div className="text-[10px] font-black tracking-widest text-sky-200">SEGNALE GENERATO</div>
            <div className="mt-2 overflow-hidden rounded-xl border border-sky-200/20 bg-[#07111f] p-2"><svg viewBox="0 0 800 800" className="mx-auto w-full max-w-[320px]" role="img" aria-label="Anteprima mandala Crop Circles"><circle cx="400" cy="400" r="300" fill="none" stroke="#64748b" strokeWidth="3"/><circle cx="400" cy="400" r="220" fill="none" stroke="#64748b" strokeWidth="3"/><circle cx="400" cy="400" r="120" fill="none" stroke="#64748b" strokeWidth="3"/>{Array.from({length:16},(_,i)=><ellipse key={i} cx="400" cy="250" rx="28" ry="78" transform={`rotate(${i*22.5} 400 400)`} fill="none" stroke="#bae6fd" strokeWidth="3"/>)}{cropBits.map((bit,i)=>{const a=(i/Math.max(cropBits.length,1))*Math.PI*2-Math.PI/2;const r=235-(Math.floor(i/96)%4)*34;return <circle key={i} cx={400+Math.cos(a)*r} cy={400+Math.sin(a)*r} r={bit?8:5} fill={bit?"#d9f99d":"#7dd3fc"} stroke="#0f172a" strokeWidth="2"/>})}<path d="M400 355 L412 388 L445 400 L412 412 L400 445 L388 412 L355 400 L388 388Z" fill="#fbbf24"/></svg></div><pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px] leading-5 text-white">{cropResult || "Scrivi un messaggio per generare il codice."}</pre>
            {cropMode === "decode" && cropText.trim() && !cropResult && <p className="mt-2 text-xs text-rose-200">Codice non valido o testo non UTF-8.</p>}
            {cropMode === "encode" && cropResult && <button type="button" onClick={() => onPrepareMessage?.(cropResult, cropSvgFile())} className="mt-3 w-full rounded-xl bg-sky-200 px-4 py-3 text-sm font-black text-slate-950">📡 Invia mandala + codice nella chat</button>}
          </div>
          <p className="text-[10px] leading-relaxed text-sky-100/60">L’invio viene preparato nella conversazione aperta: sarai tu a premere Invia. Se ENIGMA è attivo nella chat, il messaggio verrà cifrato dal normale flusso ENIGMA.</p>
        </div>}
        {section === "alerts" && <div className="rounded-xl border-2 border-red-500 bg-red-950/30 p-5"><div className="flex items-center gap-3"><span className="h-4 w-4 animate-pulse rounded-full bg-red-500 shadow-[0_0_20px_6px_#ef444477]"/><h4 className="text-lg font-black text-red-200">CENTRO ALLARMI CIVILI</h4></div><p className="mt-3 text-sm text-white/80">Questa sezione non riceve ancora feed ufficiali in tempo reale. Non mostraremo falsi allarmi: per emergenze chiama il numero unico europeo.</p><a href="tel:112" className="mt-4 inline-block rounded-xl bg-red-700 px-5 py-3 text-sm font-black text-white">CHIAMA 112</a><p className="mt-3 text-[10px] text-red-100/70">Le segnalazioni degli utenti dovranno essere verificate prima di diventare avvisi pubblici.</p></div>}
      </div>}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t-4 border-dashed border-[#d4b34f] bg-[#101810] px-4 py-3 text-[9px] font-bold tracking-widest text-emerald-50/60"><span>RIVERSPEND · RIVERSIGNALS</span><span>AREA51 · CIVIL SAFETY & FIELD TOOLS</span></footer>
    </div>
  </div>;
}
