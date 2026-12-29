import { useEffect, useRef, useState } from "react";
import SignalsSurvivalManual from "./SignalsSurvivalManual";
import SignalsAlienAlphabet from "./SignalsAlienAlphabet";
import RiverAlphabetTranslator from "./RiverAlphabetTranslator";

const modules = [
  { id: "compass", title: "Bussola & punti cardinali", tag: "ORIENTAMENTO", icon: "🧭", art: "from-emerald-950 via-[#536b42] to-slate-950", desc: "Nord, Sud, Est, Ovest e direzione in gradi." },
  { id: "gps", title: "GPS & posizione", tag: "LOCALIZZAZIONE", icon: "🛰️", art: "from-slate-950 via-blue-950 to-emerald-950", desc: "Coordinate e posizione solo quando scegli di condividerle." },
  { id: "maps", title: "Carte topografiche", tag: "CARTOGRAFIA", icon: "🗺️", art: "from-[#526b3d] via-[#9a9b63] to-[#263b2a]", desc: "Esplora il territorio, rilievi e mappe di base." },
  { id: "survival", title: "Pacchetto Sopravvivenza", tag: "ZAINO · ACQUA · RIPARO · FUOCO", icon: "🎒", art: "from-[#263b2a] via-[#8a7540] to-[#101810]", desc: "Checklist zaino, acqua potabile, nord con spillo e foglia, riparo con legna, fuoco sicuro e primo soccorso, con disegni originali." },
  { id: "recon", title: "Ricognizione civile", tag: "OSSERVAZIONE", icon: "🔭", art: "from-[#263b2a] via-[#69764a] to-[#111c16]", desc: "Annotazioni e segnalazioni ambientali geolocalizzate." },
  { id: "nbcr", title: "Allerta NBCR", tag: "SICUREZZA CIVILE", icon: "☢️", art: "from-red-950 via-[#5a2020] to-slate-950", desc: "Allarmi NBC/NBCR onesti: procedure ufficiali, riparo, decontaminazione base e 112. Nessun feed ufficiale collegato." },
  { id: "alerts", title: "Centro allarmi", tag: "EMERGENZE", icon: "🚨", art: "from-[#450b0b] via-red-800 to-[#160b0b]", desc: "Contatti, checklist e avvisi con stato di verifica." },
  { id: "enigma", title: "ENIGMA · Cristorfer", tag: "MESSAGGI CIFRATI", icon: "🔐", art: "from-stone-950 via-[#66502b] to-[#1b1710]", desc: "Messaggi cifrati ENIGMA Cristorfer, con consenso di entrambi nella chat privata." },
  { id: "morse", title: "Codice Morse", tag: "SEGNALI", icon: "〰️", art: "from-slate-950 via-slate-700 to-black", desc: "Conversione testo, punti, linee e segnale audio." },
  { id: "nato", title: "Alfabeto NATO", tag: "FONETICA", icon: "🔠", art: "from-[#233b2a] via-[#65724b] to-[#151e17]", desc: "Alfabeto fonetico internazionale e pronuncia." },
  { id: "radio", title: "Walkie-talkie", tag: "COMUNICAZIONE", icon: "📻", art: "from-[#17251c] via-[#4c5b43] to-[#101510]", desc: "Push-to-talk per messaggi vocali; messaggio vocale push-to-talk nella chat aperta." },
  { id: "translator", title: "🌍 Traduttore Alfabeti e Lingue", tag: "EGIZIANO VERO · CINESE · GIAPPONESE · ARABO · EBRAICO", icon: "🌍", art: "from-[#451a03] via-[#92400e] to-[#111827]", desc: "Geroglifici egiziani veri Unicode, Maya e Azteco didattici, cinese, giapponese, arabo, aramaico ed ebraico con significato e pronuncia." },
  { id: "alien", title: "👽 Alfabeti Antichi SpaceSignals", tag: "ALIENO · EGIZIANO · MAYA · ARAMAICO · PRIMITIVO · ELFICO · RUNICO · ROMANO", icon: "👽", art: "from-[#07111f] via-[#164e63] to-[#1e1b4b]", desc: "Alfabeti inventati SpaceSignals, separati da quelli veri: alieno, egiziano giocoso, Maya giocoso, aramaico giocoso, primitivo, elfico, runico e romano originali." }
];

function cardinalName(degrees) {
  return ["Nord","Nord-Est","Est","Sud-Est","Sud","Sud-Ovest","Ovest","Nord-Ovest"][Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}
function CompassRose({ degrees }) {
  const dial = degrees == null ? 0 : -degrees;
  return <div className="relative mx-auto h-48 w-48 rounded-full border-[7px] border-[#d4b34f] bg-[radial-gradient(circle,#e5e7d4_0%,#879477_54%,#263b2a_56%,#17231a_100%)] shadow-[0_0_0_5px_#111827,0_0_24px_#d4b34f66]" aria-label={degrees == null ? "Bussola in attesa del sensore" : "Bussola: stai guardando verso " + cardinalName(degrees)}>
    <div className="absolute inset-0 rounded-full transition-transform duration-150 ease-linear" style={{transform:"rotate("+dial+"deg)"}}>
      {["N","E","S","O"].map((point,i)=><span key={point} className={"absolute left-1/2 top-1/2 text-base font-black "+(point==="N"?"text-red-700":"text-slate-950")} style={{transform:"translate(-50%,-50%) rotate("+(i*90)+"deg) translateY(-76px) rotate("+(-i*90)+"deg)"}}>{point}</span>)}
      {[0,45,90,135,180,225,270,315].map(mark=><span key={mark} className="absolute left-1/2 top-1/2 h-3 w-[2px] bg-slate-900/70" style={{transform:"translate(-50%,-50%) rotate("+mark+"deg) translateY(-64px)"}} />)}
      <div className="absolute left-1/2 top-[22px] h-0 w-0 -translate-x-1/2 border-x-[10px] border-x-transparent border-b-[54px] border-b-red-600" />
      <div className="absolute bottom-[22px] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[10px] border-x-transparent border-t-[54px] border-t-slate-800" />
    </div>
    <div className="absolute left-1/2 top-0 z-10 h-5 w-[3px] -translate-x-1/2 rounded bg-amber-200 shadow" />
    <div className="absolute left-1/2 top-1/2 z-10 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-200 bg-slate-900" />
  </div>;
}
const nbcChecklist = ["Entra o resta al chiuso se le autorità lo indicano","Chiudi porte, finestre e prese d'aria esterne","Spegni condizionatori e ventilazione che pesca aria fuori","Allontanati da finestre e pareti esterne","Non toccare sostanze, polveri o oggetti sospetti","Ascolta radio, IT-alert e canali ufficiali","Chiama il 112 solo per pericolo o sintomi immediati","Non prendere iodio o farmaci senza indicazione sanitaria"];

export default function SignalsArea51({ open, onClose, onOpenFieldTools, onOpenEnigma, onSendAlien, onSendTranslator, canSendAlien = false }) {
  const [section, setSection] = useState("home");
  const [heading, setHeading] = useState(null);
  const [coords, setCoords] = useState(null);
  const [gpsError, setGpsError] = useState("");
  const [reportType, setReportType] = useState("Sospetto evento NBCR");
  const [reportText, setReportText] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const [alarmConfirmed, setAlarmConfirmed] = useState(false);
  const [compassStatus, setCompassStatus] = useState("Tocca «Attiva sensore bussola», tieni il telefono piatto e in verticale.");
  const [compassSource, setCompassSource] = useState("");
  const [compassAccuracy, setCompassAccuracy] = useState(null);
  const [gpsCourse, setGpsCourse] = useState(null);
  const [nbcDone, setNbcDone] = useState({});
  const smoothHeadingRef = useRef(null);
  const absoluteSeenRef = useRef(0);

  useEffect(() => {
    if (!open) { setSection("home"); setReportStatus(""); return; }
    try {
      const saved = JSON.parse(window.localStorage.getItem("signals-area51-notes-v1") || "{}");
      if (saved.reportText) setReportText(saved.reportText);
      if (saved.reportType) setReportType(saved.reportType);
    } catch {}
  }, [open]);
  useEffect(() => {
    try { window.localStorage.setItem("signals-area51-notes-v1", JSON.stringify({ reportText, reportType })); } catch {}
  }, [reportText, reportType]);

  useEffect(() => {
    if (!open || section !== "compass" || typeof window === "undefined") return;
    smoothHeadingRef.current = null;
    absoluteSeenRef.current = 0;
    setHeading(null);
    setCompassAccuracy(null);
    setCompassSource("");
    setCompassStatus("In attesa del sensore magnetico assoluto… tieni il telefono piatto, lontano da metallo e calamite.");
    const screenAngle = () => {
      const angle = window.screen?.orientation?.angle ?? window.orientation ?? 0;
      return Number.isFinite(angle) ? angle : 0;
    };
    const accept = (raw, source, accuracy) => {
      if (raw == null || !Number.isFinite(raw)) return;
      const target = ((raw % 360) + 360) % 360;
      const previous = smoothHeadingRef.current;
      let next = target;
      if (previous != null) {
        const delta = ((target - previous + 540) % 360) - 180;
        if (Math.abs(delta) < 0.35) return;
        next = ((previous + delta * 0.28) % 360 + 360) % 360;
      }
      smoothHeadingRef.current = next;
      setHeading(Math.round(next));
      setCompassSource(source);
      if (accuracy != null && Number.isFinite(accuracy) && accuracy >= 0) setCompassAccuracy(Math.round(accuracy));
      setCompassStatus("Sensore attivo: la N rossa indica il nord magnetico. Calibra con un movimento a forma di 8 se devia.");
    };
    const handler = event => {
      if (event.webkitCompassHeading != null && Number.isFinite(event.webkitCompassHeading)) {
        absoluteSeenRef.current = Date.now();
        accept(event.webkitCompassHeading, "iOS · nord magnetico", event.webkitCompassAccuracy);
        return;
      }
      if (event.absolute === true && event.alpha != null && Number.isFinite(event.alpha)) {
        absoluteSeenRef.current = Date.now();
        accept(360 - event.alpha + screenAngle(), "Android · sensore assoluto, nord magnetico", null);
        return;
      }
      if (!absoluteSeenRef.current) {
        setCompassStatus("Questo browser manda solo orientamento relativo: non segue il nord, quindi non mostro una direzione falsa. Prova Chrome/Android o Safari/iOS, attiva la posizione e calibra a forma di 8.");
      }
    };
    window.addEventListener("deviceorientationabsolute", handler, true);
    window.addEventListener("deviceorientation", handler, true);
    const timer = window.setTimeout(() => {
      if (!absoluteSeenRef.current) setCompassStatus("Nessun sensore magnetico assoluto ricevuto. Controlla permessi sensori/posizione, togli cover magnetiche, calibra a forma di 8 oppure usa direzione GPS in movimento e sole come riserva.");
    }, 3500);
    return () => {
      window.clearTimeout(timer);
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
    setReportStatus("Segnalazione salvata solo su questo telefono. Non è stata inviata alle autorità né verificata: in pericolo chiama il 112.");
  };
  const openFieldTab = tab => { onClose?.(); onOpenFieldTools?.(tab); };
  const activateCompass = async () => {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        const result = await DeviceOrientationEvent.requestPermission();
        setCompassStatus(result === "granted" ? "Permesso concesso: muovi lentamente il telefono a forma di 8 per calibrare." : "Permesso sensori negato: abilitalo nelle impostazioni del sito/browser, poi riprova.");
      } else {
        setCompassStatus("Sensore richiesto: tieni il telefono piatto in verticale e calibralo con un movimento lento a forma di 8, lontano da auto, metallo e calamite.");
      }
    } catch {
      setCompassStatus("Il browser ha bloccato il sensore. Controlla permessi sensori e posizione nelle impostazioni del sito.");
    }
  };
  const startGpsCourse = () => {
    if (!navigator.geolocation) { setCompassStatus("GPS non disponibile in questo browser."); return; }
    setCompassStatus("Direzione GPS richiesta: funziona solo mentre ti muovi, non da fermo.");
    navigator.geolocation.watchPosition(
      p => {
        setCoords({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) });
        if (p.coords.heading != null && Number.isFinite(p.coords.heading) && (p.coords.speed == null || p.coords.speed > 0.8)) setGpsCourse(Math.round(p.coords.heading));
      },
      e => setCompassStatus(e.message || "Posizione GPS non disponibile."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 }
    );
  };
  const declination = coords && coords.lat > 35 && coords.lat < 72 && coords.lon > -12 && coords.lon < 35 ? Math.round((0.28 * (coords.lon - 2)) * 10) / 10 : null;
  const trueHeading = heading != null && declination != null ? Math.round((heading + declination + 360) % 360) : null;

  return <div className="fixed inset-0 z-[115] overflow-y-auto bg-[#080d0a]/95 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="area51-title">
    <div className="mx-auto max-w-5xl overflow-hidden rounded-[26px] border-[5px] border-[#d4b34f] bg-[#18241b] shadow-[0_0_0_4px_#111827,0_0_35px_#dc262655]">
      <header className="relative overflow-hidden border-b-4 border-dashed border-[#d4b34f] bg-[linear-gradient(115deg,#17251b,#43553a,#18241b)] p-4 text-white sm:p-6">
        <div className="absolute right-4 top-4 flex items-center gap-2"><span className="h-3 w-3 animate-pulse rounded-full bg-red-500 shadow-[0_0_14px_#ef4444]"/><span className="h-3 w-3 animate-pulse rounded-full bg-red-500 shadow-[0_0_14px_#ef4444] [animation-delay:300ms]"/><span className="h-3 w-3 animate-pulse rounded-full bg-red-500 shadow-[0_0_14px_#ef4444] [animation-delay:600ms]"/></div>
        <div className="text-[10px] font-black uppercase tracking-[.35em] text-amber-200">RiverSignals · Special Operations Hub</div>
        <h2 id="area51-title" className="mt-2 text-3xl font-black tracking-[.12em] text-[#f4d36d] sm:text-4xl">AREA51 <span className="text-white">· TOP SECRET</span></h2>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-emerald-50/80">È il centro strumenti speciali di SpaceSignals: bussola, posizione, mappe, sopravvivenza, segnali e sicurezza civile. Tocca un comparto per usarlo, «Chiudi» per uscire. Niente viene inviato senza il tuo tocco.</p>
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
          <div className="border-t border-amber-300/30 bg-[#202d22] p-3"><h3 className="text-sm font-black text-[#f4d36d]">{item.title}</h3><p className="mt-1 text-xs leading-relaxed text-emerald-50/70">{item.desc}</p><div className="mt-3 flex items-center justify-between text-[9px] font-black tracking-widest text-amber-200"><span>APRI COMPARTO</span><span>↗</span></div></div>
        </button>)}
      </div> : <div className="min-h-[430px] bg-[#18241b] p-4 text-white sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3"><div><div className="text-[10px] font-black tracking-[.3em] text-amber-300">{active?.tag || "AREA51"}</div><h3 className="mt-1 text-xl font-black text-[#f4d36d]">{active?.title || "Centro operativo"}</h3></div><button type="button" onClick={() => setSection("home")} className="rounded-lg border border-amber-300/60 px-3 py-2 text-xs font-bold text-amber-100">← Tutti i comparti</button></div>
        {section === "compass" && <div className="grid gap-5 sm:grid-cols-2 sm:items-start"><div className="rounded-2xl border border-amber-300/40 bg-[#101810] p-5"><CompassRose degrees={heading}/><div className="mt-4 text-center text-2xl font-black text-amber-200">{heading == null ? "—°" : heading+"°"} <span className="text-sm">{heading == null ? "in attesa sensore" : cardinalName(heading)+" · nord magnetico"}</span></div>{compassSource && <p className="mt-1 text-center text-[11px] font-bold text-emerald-100/80">{compassSource}{compassAccuracy != null ? " · precisione stimata ±"+compassAccuracy+"°" : ""}</p>}{trueHeading != null && <p className="mt-1 text-center text-xs text-amber-100">Nord vero stimato: <b>{trueHeading}° {cardinalName(trueHeading)}</b> (declinazione europea approssimata {declination > 0 ? "+" : ""}{declination}°, non usare per navigazione critica)</p>}<p role="status" className="mt-3 rounded-xl bg-[#263b2a] p-3 text-center text-xs leading-relaxed text-emerald-50/85">{compassStatus}</p><button type="button" onClick={activateCompass} className="mt-3 w-full rounded-xl bg-[#d4b34f] px-4 py-3 text-sm font-black text-slate-950">🧭 Attiva sensore bussola</button><button type="button" onClick={startGpsCourse} className="mt-2 w-full rounded-xl border border-amber-300/60 px-4 py-3 text-sm font-black text-amber-100">🛰️ Direzione GPS mentre mi muovo</button>{gpsCourse != null && <p className="mt-2 text-center text-sm font-bold text-sky-200">Direzione di movimento GPS: {gpsCourse}° {cardinalName(gpsCourse)}</p>}</div><div className="space-y-4"><div className="rounded-2xl border border-amber-300/30 bg-[#263b2a] p-4"><h4 className="font-bold text-amber-200">Calibrazione corretta</h4><ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-emerald-50/85"><li>Tieni il telefono piatto, schermo in alto e in verticale.</li><li>Muovilo lentamente a forma di <b>8</b> per 10 secondi.</li><li>Allontanati da auto, cancelli, altoparlanti, calamite e cover magnetiche.</li><li>La <b>N rossa</b> deve restare verso il nord mentre giri tu: la linea chiara in alto è dove guarda il telefono.</li></ol><p className="mt-3 text-[11px] text-emerald-50/65">Android: usa Chrome e consenti sensori/posizione del sito. iPhone: Safari chiederà il permesso movimento. Se il sensore è solo relativo, SpaceSignals lo dichiara e non inventa il nord.</p></div><div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-bold text-amber-200">Riserva senza sensore</h4><p className="mt-2 text-xs leading-relaxed text-emerald-50/85">Sole: al mattino è circa a Est, a mezzogiorno circa a Sud in Italia, la sera circa a Ovest. Di notte la Stella Polare indica circa il Nord. Il muschio da solo <b>non</b> è affidabile.</p><div className="mt-3 grid grid-cols-2 gap-2">{[["N","Nord"],["E","Est"],["S","Sud"],["O","Ovest"]].map(([a,b])=><div key={a} className="rounded-lg border border-white/15 bg-black/20 p-3"><b className="text-2xl text-amber-200">{a}</b><div className="text-xs">{b}</div></div>)}</div></div></div></div>}
        {section === "gps" && <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-5"><p className="text-sm text-emerald-50/80">La posizione viene letta soltanto dopo aver premuto il pulsante e concesso il permesso del browser.</p><button type="button" onClick={requestGps} className="mt-4 rounded-xl border-2 border-amber-300 bg-[#d4b34f] px-4 py-3 text-sm font-black text-slate-950">📍 Rileva la mia posizione</button>{gpsError && <p role="alert" className="mt-3 text-sm text-red-300">{gpsError}</p>}{coords && <div className="mt-4 rounded-xl bg-[#263b2a] p-4 text-sm"><div>Latitudine: <b>{coords.lat.toFixed(6)}</b></div><div>Longitudine: <b>{coords.lon.toFixed(6)}</b></div><div>Precisione stimata: ±{coords.accuracy} m</div><a className="mt-3 inline-block underline text-amber-200" href={"https://www.openstreetmap.org/?mlat="+coords.lat+"&mlon="+coords.lon+"#map=15/"+coords.lat+"/"+coords.lon} target="_blank" rel="noreferrer">Apri la mappa</a><p className="mt-2 text-[10px] text-emerald-50/60">Le coordinate restano in questa schermata: non vengono inviate automaticamente.</p></div>}</div>}
        {section === "maps" && <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4"><div className="text-5xl">⛰️ 🗺️</div><p className="mt-3 text-sm text-emerald-50/80">Apri una cartografia libera per consultare territorio, strade e sentieri. Le mappe possono richiedere connessione e non sostituiscono carte ufficiali o dispositivi di navigazione dedicati.</p><div className="mt-4 flex flex-wrap gap-2"><a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer" className="inline-block rounded-xl bg-[#d4b34f] px-4 py-3 text-sm font-black text-slate-950">Apri OpenStreetMap ↗</a><a href="https://opentopomap.org/" target="_blank" rel="noreferrer" className="inline-block rounded-xl border border-amber-300/60 px-4 py-3 text-sm font-black text-amber-100">Curve di livello OpenTopoMap ↗</a></div><p className="mt-3 text-[11px] text-emerald-50/60">Le curve di livello uniscono punti alla stessa altitudine: più sono vicine, più il pendio è ripido.</p></div>}
        {section === "survival" && <SignalsSurvivalManual />}
        {section === "recon" && <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-bold text-amber-200">Taccuino di osservazione</h4><textarea value={reportText} onChange={e=>setReportText(e.target.value)} rows={5} placeholder="Annota condizioni ambientali, ostacoli o informazioni utili alla sicurezza…" className="mt-3 w-full rounded-xl border border-amber-300/30 bg-[#263b2a] p-3 text-sm text-white placeholder:text-emerald-100/50"/><button type="button" disabled={!reportText.trim()} onClick={() => navigator.clipboard?.writeText(reportText)} className="mt-3 rounded-xl bg-[#d4b34f] px-4 py-2 text-sm font-black text-slate-950 disabled:opacity-40">Copia nota</button><p className="mt-2 text-[10px] text-emerald-50/60">Le note sono salvate solo su questo telefono e non sono condivise. Puoi copiarle con il pulsante qui sotto.</p></div>}
        {section === "nbcr" && <div className="space-y-4"><div className="rounded-xl border-2 border-red-500 bg-red-950/40 p-4"><div className="flex items-center gap-3"><span className="text-4xl">☢️</span><div><b className="text-red-200">ALLARMI NBC / NBCR</b><p className="text-xs text-red-100/80">Nucleare · Biologico · Chimico · Radiologico</p></div></div><p className="mt-3 rounded-lg bg-black/30 p-3 text-xs font-bold leading-relaxed text-amber-100">SpaceSignals non ha ancora un feed di allarme ufficiale collegato e non inventa allarmi. Gli allarmi veri arrivano da IT-alert, sirene, radio/notizie e autorità. In pericolo immediato o sintomi chiama il 112.</p><div className="mt-3 flex flex-wrap gap-2"><a href="tel:112" className="rounded-xl bg-red-700 px-5 py-3 text-sm font-black text-white">☎️ CHIAMA 112</a><a href="https://rischi.protezionecivile.it/en/nuclear/are-you-prepared/" target="_blank" rel="noreferrer" className="rounded-xl border border-red-300/60 px-4 py-3 text-sm font-black text-red-100">Protezione Civile · nucleare ↗</a><a href="https://www.protezionecivile.gov.it/it/comunicato-stampa/it-alert-non-esiste-alcuna-app-attenzione-alle-truffe/" target="_blank" rel="noreferrer" className="rounded-xl border border-amber-300/60 px-4 py-3 text-sm font-black text-amber-100">IT-alert ufficiale · anti-truffa ↗</a></div></div><div className="grid gap-4 md:grid-cols-2"><div className="rounded-xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-black text-amber-200">✅ Checklist riparo</h4><div className="mt-3 space-y-2">{nbcChecklist.map(item=><label key={item} className="flex items-start gap-2 rounded-lg bg-[#263b2a] p-3 text-xs leading-relaxed text-emerald-50/90"><input type="checkbox" checked={!!nbcDone[item]} onChange={e=>setNbcDone(prev=>({...prev,[item]:e.target.checked}))} className="mt-0.5"/>{item}</label>)}</div></div><div className="space-y-4"><div className="rounded-xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-black text-amber-200">🏠 Sigilla e stai dentro</h4><p className="mt-2 text-xs leading-relaxed text-emerald-50/85">Se le autorità indicano riparo al chiuso: entra in un edificio, chiudi porte/finestre e prese d'aria, spegni condizionatori e ventilazione esterna, resta lontano da finestre e pareti esterne. Non uscire finché non arriva il cessato allarme ufficiale.</p></div><div className="rounded-xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-black text-amber-200">🚿 Decontaminazione base sicura</h4><p className="mt-2 text-xs leading-relaxed text-emerald-50/85">Solo se eri fuori e le autorità lo indicano: togli scarpe e vestiti esterni senza scuoterli, chiudili in un sacco lontano da persone/animali, lava mani e parti esposte o fai doccia con acqua e sapone. Non usare candeggina o sostanze aggressive sulla pelle. Per sintomi o contatto diretto chiama il 112.</p></div><div className="rounded-xl border border-red-400/40 bg-red-950/30 p-4"><h4 className="font-black text-red-200">⛔ Non fare</h4><p className="mt-2 text-xs leading-relaxed text-red-50/85">Non avvicinarti per foto o verifiche, non toccare polveri/liquidi/oggetti sospetti, non mangiare cibo esposto all'aperto, non prendere iodio o farmaci di tua iniziativa, non rilanciare voci non verificate.</p></div></div></div><form onSubmit={submitReport} className="rounded-xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-black text-amber-200">📝 Nota personale, non allarme ufficiale</h4><label className="mt-3 block text-xs font-bold text-amber-200">Tipo di osservazione</label><select value={reportType} onChange={e=>setReportType(e.target.value)} className="mt-2 w-full rounded-lg bg-[#263b2a] p-3 text-sm text-white"><option>Sospetto evento NBCR</option><option>Odore o nube sospetta</option><option>Oggetto o materiale sospetto</option><option>Avviso ricevuto da autorità</option></select><label className="mt-3 block text-xs font-bold text-amber-200">Descrizione (senza avvicinarti)</label><textarea value={reportText} onChange={e=>setReportText(e.target.value)} rows={3} className="mt-2 w-full rounded-lg bg-[#263b2a] p-3 text-sm text-white" placeholder="Descrivi soltanto ciò che hai osservato da una posizione sicura."/><label className="mt-3 flex items-start gap-2 text-xs text-emerald-50/80"><input type="checkbox" checked={alarmConfirmed} onChange={e=>setAlarmConfirmed(e.target.checked)} className="mt-0.5"/> Ho capito che questa nota resta sul telefono, non è un allarme ufficiale e non sostituisce il 112.</label><button disabled={!alarmConfirmed || !reportText.trim()} className="mt-4 rounded-lg bg-red-700 px-4 py-3 text-sm font-black text-white disabled:opacity-40">Salva nota sul telefono</button>{reportStatus && <p role="status" className="mt-3 rounded-lg bg-amber-100 p-3 text-xs text-amber-950">{reportStatus}</p>}</form></div>}
        {section === "translator" && <RiverAlphabetTranslator canSend={canSendAlien} onSendTranslator={(text, system) => { onClose?.(); onSendTranslator?.(text, system); }} />}
        {section === "alien" && <SignalsAlienAlphabet canSend={canSendAlien} onSendAlien={(text, alphabet) => { onClose?.(); onSendAlien?.(text, alphabet); }} />}
        {section === "alerts" && <div className="space-y-4"><div className="rounded-xl border-2 border-red-500 bg-red-950/30 p-5"><div className="flex items-center gap-3"><span className="h-4 w-4 animate-pulse rounded-full bg-red-500 shadow-[0_0_20px_6px_#ef444477]"/><h4 className="text-lg font-black text-red-200">CENTRO ALLARMI CIVILI</h4></div><p className="mt-3 text-sm leading-relaxed text-white/85">Nessun feed ufficiale di allarme è collegato a SpaceSignals in questo momento: qui trovi procedure e canali veri, non allarmi inventati. Gli avvisi pubblici veri arrivano da <b>IT-alert</b>, sirene, radio/notizie, Comune, Prefettura e Protezione Civile. Le notifiche SpaceSignals per allarmi partiranno solo con una fonte ufficiale verificata.</p><div className="mt-4 flex flex-wrap gap-2"><a href="tel:112" className="rounded-xl bg-red-700 px-5 py-3 text-sm font-black text-white">CHIAMA 112</a><button type="button" onClick={() => setSection("nbcr")} className="rounded-xl border border-red-300/60 px-4 py-3 text-sm font-black text-red-100">☢️ Apri allarmi NBC/NBCR</button><a href="https://www.protezionecivile.gov.it/it/comunicato-stampa/it-alert-non-esiste-alcuna-app-attenzione-alle-truffe/" target="_blank" rel="noreferrer" className="rounded-xl border border-amber-300/60 px-4 py-3 text-sm font-black text-amber-100">IT-alert ufficiale ↗</a></div></div><div className="grid gap-3 sm:grid-cols-3">{[["📱 IT-alert","Messaggio cell broadcast delle autorità sul telefono in area: leggilo tutto e segui le istruzioni. Non chiede soldi, password o app."],["📻 Radio e notizie","Ascolta radio/TV e canali ufficiali locali: Comune, Prefettura, Protezione Civile."],["🏠 Riparo","Se indicato: stai dentro, chiudi porte/finestre e ventilazione esterna, aspetta il cessato allarme."]].map(([title,text])=><div key={title} className="rounded-xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="font-black text-amber-200">{title}</h4><p className="mt-2 text-xs leading-relaxed text-emerald-50/85">{text}</p></div>)}</div></div>}
      </div>}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t-4 border-dashed border-[#d4b34f] bg-[#101810] px-4 py-3 text-[9px] font-bold tracking-widest text-emerald-50/60"><span>RIVERSPEND · RIVERSIGNALS</span><span>AREA51 · CIVIL SAFETY & FIELD TOOLS</span></footer>
    </div>
  </div>;
}
