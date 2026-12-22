import { useEffect, useRef, useState } from "react";
import SignalsBrevityCodes from "./SignalsBrevityCodes";

const NATO = {
  A: "Alfa", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo", F: "Foxtrot",
  G: "Golf", H: "Hotel", I: "India", J: "Juliett", K: "Kilo", L: "Lima",
  M: "Mike", N: "November", O: "Oscar", P: "Papa", Q: "Quebec", R: "Romeo",
  S: "Sierra", T: "Tango", U: "Uniform", V: "Victor", W: "Whiskey",
  X: "X-ray", Y: "Yankee", Z: "Zulu"
};

const MORSE = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.",
  H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.",
  O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-",
  V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
  "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--",
  "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...",
  ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", "_": "..--.-",
  "\"": ".-..-.", "$": "...-..-", "@": ".--.-."
};
const REVERSE_MORSE = Object.fromEntries(Object.entries(MORSE).map(([letter, code]) => [code, letter]));

function normalizeText(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
}
function encodeNato(value) {
  return normalizeText(value).trim().split(/\s+/).filter(Boolean)
    .map((word) => Array.from(word).map((char) => NATO[char] || char).join(" "))
    .join("   /   ");
}
function encodeMorse(value) {
  return normalizeText(value).split("").map((char) => {
    if (char === " ") return "/";
    return MORSE[char] || "";
  }).filter((item) => item !== "").join(" ");
}
function decodeMorse(value) {
  return String(value || "").trim().split(/\s*\/\s*/).map((word) => {
    if (!word.trim()) return "";
    return word.trim().split(/\s+/).map((code) => REVERSE_MORSE[code] || "�").join("");
  }).join(" ");
}

export default function SignalsFieldTools({ open, onClose, canTalk, onVoiceReady, initialTab = "nato" }) {
  const [tab, setTab] = useState("nato");
  const [text, setText] = useState("");
  const [morseText, setMorseText] = useState("");
  const [morseMode, setMorseMode] = useState("encode");
  const [speaking, setSpeaking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingError, setRecordingError] = useState("");
  const [copied, setCopied] = useState("");
  const [compassHeading, setCompassHeading] = useState(null);
  const [compassStatus, setCompassStatus] = useState("Premi Avvia bussola e consenti l’accesso ai sensori.");
  const compassActiveRef = useRef(false);
  const compassListenerRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const pressHeldRef = useRef(false);
  const audioContextRef = useRef(null);

  useEffect(() => { if (open && ["nato", "morse", "ptt", "brevity", "compass"].includes(initialTab)) setTab(initialTab); }, [open, initialTab]);

  const natoOutput = encodeNato(text);
  const morseOutput = morseMode === "encode" ? encodeMorse(morseText) : decodeMorse(morseText);

  useEffect(() => {
    if (open) return;
    stopCompass();
    pressHeldRef.current = false;
    if (recorderRef.current?.state === "recording") {
      try { recorderRef.current.stop(); } catch {}
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeaking(false);
    setRecording(false);
  }, [open]);

  useEffect(() => () => {
    if (compassListenerRef.current && typeof window !== "undefined") {
      window.removeEventListener("deviceorientationabsolute", compassListenerRef.current, true);
      window.removeEventListener("deviceorientation", compassListenerRef.current, true);
      compassListenerRef.current = null;
    }
    compassActiveRef.current = false;
    pressHeldRef.current = false;
    try { if (recorderRef.current?.state === "recording") recorderRef.current.stop(); } catch {}
    streamRef.current?.getTracks().forEach((track) => track.stop());
    try { audioContextRef.current?.close(); } catch {}
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  }, []);

  function stopCompass() {
    compassActiveRef.current = false;
    if (compassListenerRef.current) {
      window.removeEventListener("deviceorientationabsolute", compassListenerRef.current, true);
      window.removeEventListener("deviceorientation", compassListenerRef.current, true);
      compassListenerRef.current = null;
    }
    setCompassStatus("Bussola in pausa.");
  }

  function handleCompassOrientation(event) {
    let heading = null;
    if (Number.isFinite(event.webkitCompassHeading)) heading = event.webkitCompassHeading;
    // Alpha from a non-absolute DeviceOrientationEvent is relative to the device,
    // not north; presenting it as a compass bearing would be misleading.
    else if (event.absolute === true && Number.isFinite(event.alpha)) heading = (360 - event.alpha + 360) % 360;
    if (heading !== null) {
      setCompassHeading(Math.round(heading) % 360);
      setCompassStatus("Sensore attivo · mantieni il telefono lontano da magneti e metallo.");
    }
  }

  async function startCompass() {
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
      setCompassStatus("Questo dispositivo o browser non espone il sensore di orientamento.");
      return;
    }
    try {
      const Sensor = window.DeviceOrientationEvent;
      if (typeof Sensor.requestPermission === "function") {
        const permission = await Sensor.requestPermission();
        if (permission !== "granted") throw new Error("Permesso sensori non concesso.");
      }
      stopCompass();
      compassActiveRef.current = true;
      compassListenerRef.current = (event) => handleCompassOrientation(event);
      window.addEventListener("deviceorientationabsolute", compassListenerRef.current, true);
      window.addEventListener("deviceorientation", compassListenerRef.current, true);
      setCompassStatus("Attendo i dati del sensore…");
    } catch (error) {
      setCompassStatus(error?.message || "Impossibile attivare la bussola.");
    }
  }

  async function copyText(value, label) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setCopied("Copia non disponibile: seleziona il testo");
    }
  }

  function speakNato() {
    if (!natoOutput || typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(natoOutput.replaceAll("/", "pausa"));
    utterance.lang = "en-US";
    utterance.pitch = 0.95;
    utterance.volume = 1;
    utterance.rate = 0.55;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  async function playMorse() {
    const code = morseMode === "encode" ? encodeMorse(morseText) : encodeMorse(decodeMorse(morseText));
    if (!code) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      setRecordingError("Audio Morse non supportato da questo browser.");
      return;
    }
    try {
      const context = audioContextRef.current || new AudioContextClass();
      audioContextRef.current = context;
      if (context.state !== "running") await context.resume();
      const unit = 0.18;
      let at = context.currentTime + 0.08;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 650;
      gain.gain.value = 0;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      for (const symbol of code) {
        if (symbol === "." || symbol === "-") {
          const duration = symbol === "." ? unit : unit * 3;
          gain.gain.setValueAtTime(0.12, at);
          gain.gain.setValueAtTime(0, at + duration);
          at += duration + unit;
        } else if (symbol === " ") {
          at += unit * 2;
        } else if (symbol === "/") {
          at += unit * 5;
        }
      }
      oscillator.stop(at + 0.05);
      setRecordingError("Segnale Morse riprodotto.");
    } catch (error) {
      setRecordingError("Audio Morse non avviato: " + (error?.message || "controlla il volume del telefono."));
    }
  }

  async function beginPushToTalk(event) {
    event?.preventDefault?.();
    if (!canTalk || recorderRef.current || recording) return;
    pressHeldRef.current = true;
    setRecordingError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Il browser non supporta la registrazione audio.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (!pressHeldRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        return;
      }
      const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const mimeType = candidates.find((candidate) => MediaRecorder.isTypeSupported?.(candidate));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => { if (e.data?.size) chunksRef.current.push(e.data); };
      recorder.onerror = () => {
        setRecordingError("Errore durante la registrazione PTT.");
        stopResources();
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        const extension = type.includes("mp4") ? "m4a" : "webm";
        if (blob.size && onVoiceReady) {
          onVoiceReady(new File([blob], "signals-ptt-" + Date.now() + "." + extension, { type }));
          setRecordingError("Messaggio vocale PTT pronto nella chat. Premi Invia per spedirlo.");
        } else if (!blob.size) {
          setRecordingError("Registrazione vuota: tieni premuto più a lungo e riprova.");
        }
        stream.getTracks().forEach((track) => track.stop());
        if (streamRef.current === stream) streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
      };
      recorder.start(250);
      setRecording(true);
    } catch (error) {
      pressHeldRef.current = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setRecording(false);
      setRecordingError(error?.message || "Microfono non disponibile.");
    }
  }

  function stopResources() {
    pressHeldRef.current = false;
    try {
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      else {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
      }
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setRecording(false);
    }
  }

  function endPushToTalk(event) {
    event?.preventDefault?.();
    if (!pressHeldRef.current) return;
    stopResources();
  }

  const compassDirection = compassHeading === null ? "—" : (["N","NE","E","SE","S","SW","W","NW"][Math.round(compassHeading / 45) % 8]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[110] grid place-items-center bg-slate-950/75 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-tools-title">
      <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-cyan-300/50 bg-[#071f31] shadow-2xl">
        <header className="flex items-center justify-between gap-3 bg-[#082b43] px-4 py-4 text-white">
          <div><div className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-100">Signals Field Tools</div><h2 id="signals-tools-title" className="text-xl font-black">Alfabeto · Morse · Walkie</h2></div>
          <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full border border-white/40 text-2xl" aria-label="Chiudi strumenti">×</button>
        </header>
        <nav className="flex gap-2 overflow-x-auto border-b border-cyan-200/20 bg-[#0b3550] p-3">
          {[["compass","🧭 Bussola"],["nato","🔠 NATO / ICAO"],["morse","〰 Morse"],["ptt","📻 Walkie PTT"],["brevity","📡 Brevity Codes"]].map(([id,label]) => <button key={id} type="button" onClick={() => setTab(id)} className={"shrink-0 rounded-full px-4 py-2 text-xs font-bold " + (tab === id ? "bg-[#082b43] text-white" : "bg-white text-[#082b43]")}>{label}</button>)}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === "compass" && <div className="rounded-2xl border border-cyan-200/30 bg-[#0b3550] p-5 text-white">
            <div className="text-center text-xs font-bold uppercase tracking-[0.2em] text-cyan-100">Orientamento dispositivo</div>
            <div className="mx-auto my-6 grid h-56 w-56 place-items-center rounded-full border-2 border-cyan-300/60 bg-[#071f31] shadow-[0_0_35px_rgba(34,211,238,0.12)]">
              <div className="relative grid h-44 w-44 place-items-center rounded-full border border-white/20">
                <span className="absolute top-1 text-sm font-black text-cyan-200">N</span><span className="absolute right-2 text-xs">E</span><span className="absolute bottom-1 text-xs">S</span><span className="absolute left-2 text-xs">W</span>
                <div className="text-center"><div className="text-5xl font-black tabular-nums">{compassHeading === null ? "—" : compassHeading + "°"}</div><div className="mt-1 text-sm font-bold text-cyan-200">{compassDirection}</div></div>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2"><button type="button" onClick={startCompass} className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-black text-[#052638]">Avvia bussola</button><button type="button" onClick={stopCompass} className="rounded-xl border border-cyan-200/40 px-4 py-3 text-sm font-bold text-white">Pausa</button></div>
            <p role="status" className="mt-4 rounded-xl bg-white/10 p-3 text-center text-xs leading-relaxed text-cyan-50">{compassStatus}</p>
            <p className="mt-3 text-center text-[11px] leading-relaxed text-cyan-100/70">La lettura dipende dai sensori del telefono e può non essere disponibile in tutti i browser. Calibra il dispositivo muovendolo lentamente a forma di otto; lontano da magneti e custodie magnetiche.</p>
          </div>}
          {tab === "nato" && <div>
            <p className="text-sm leading-relaxed text-slate-600">Scrivi lettere, nomi o codici. Signals li converte nell’alfabeto fonetico internazionale ICAO, parola per parola.</p>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Es. RIVERSPEND 10.0" className="mt-3 w-full rounded-2xl border border-sky-900/20 bg-white p-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-cyan-500" />
            <div className="mt-3 rounded-2xl border border-cyan-900/20 bg-white p-3">
              <div className="text-[10px] font-black uppercase tracking-wider text-cyan-800">Conversione NATO · ICAO</div>
              <p className="mt-2 min-h-12 whitespace-pre-wrap break-words text-sm font-semibold text-[#082b43]">{natoOutput || "Qui apparirà la conversione."}</p>
              <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-5">
                {Object.entries(NATO).map(([letter, word]) => <div key={letter} className="flex items-center gap-2 rounded-lg bg-[#e8f6fb] px-2 py-1.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[#082b43] text-[10px] font-black text-white">{letter}</span><span className="truncate text-[10px] font-bold text-[#082b43]">{word}</span></div>)}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={!natoOutput} onClick={() => copyText(natoOutput, "Conversione copiata")} className="rounded-xl bg-[#082b43] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Copia</button>
                <button type="button" disabled={!natoOutput} onClick={speakNato} className="rounded-xl bg-cyan-300 px-3 py-2 text-xs font-bold text-[#082b43] disabled:opacity-40">{speaking ? "Pronuncia in corso…" : "🔊 Ascolta"}</button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">La pronuncia usa la voce installata nel dispositivo; la voce disponibile dipende dal telefono.</p>
            </div>
          </div>}
          {tab === "morse" && <div>
            <p className="text-sm leading-relaxed text-slate-600">Converti testo in punti e linee oppure decodifica una sequenza Morse. Usa uno spazio fra le lettere e “ / ” fra le parole.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setMorseMode("encode")} className={"rounded-full px-4 py-2 text-xs font-bold " + (morseMode === "encode" ? "bg-[#082b43] text-white" : "bg-white text-[#082b43]")}>Testo → Morse</button>
              <button type="button" onClick={() => setMorseMode("decode")} className={"rounded-full px-4 py-2 text-xs font-bold " + (morseMode === "decode" ? "bg-[#082b43] text-white" : "bg-white text-[#082b43]")}>Morse → Testo</button>
            </div>
            <textarea value={morseText} onChange={(e) => setMorseText(e.target.value)} rows={3} placeholder={morseMode === "encode" ? "Scrivi un messaggio…" : "... --- ... / .- .. ..- - ---"} className="mt-3 w-full rounded-2xl border border-cyan-900/20 bg-white p-3 font-mono text-sm text-slate-900 outline-none focus:ring-2 focus:ring-cyan-700" />
            <div className="mt-3 rounded-2xl border border-cyan-900/20 bg-white p-3">
              <div className="text-[10px] font-black uppercase tracking-wider text-cyan-900">Risultato</div>
              <p className="mt-2 min-h-12 whitespace-pre-wrap break-words font-mono text-sm font-semibold text-[#082b43]">{morseOutput || "Qui apparirà la conversione."}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={!morseOutput} onClick={() => copyText(morseOutput, "Codice copiato")} className="rounded-xl bg-[#082b43] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Copia codice</button>
                <button type="button" disabled={!morseText.trim()} onClick={playMorse} className="rounded-xl bg-amber-300 px-3 py-2 text-xs font-bold text-[#082b43] disabled:opacity-40">🔊 Riproduci segnale</button>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Supporta lettere A–Z, numeri 0–9 e punteggiatura comune. Le lettere accentate vengono convertite nella lettera base.</p>
          </div>}
          {tab === "brevity" && <SignalsBrevityCodes />}
          {tab === "ptt" && <div>
            <div className="rounded-2xl border border-cyan-900/20 bg-white p-4">
              <div className="text-center text-5xl">📻</div>
              <h3 className="mt-2 text-center text-lg font-black text-[#082b43]">Push‑to‑Talk RiverSignals</h3>
              <p className="mt-2 text-center text-sm leading-relaxed text-slate-600">Tieni premuto mentre parli, rilascia per preparare il messaggio vocale. Potrai ascoltarlo nella chat prima di inviarlo.</p>
              <button type="button" disabled={!canTalk} onPointerDown={beginPushToTalk} onPointerUp={endPushToTalk} onPointerCancel={endPushToTalk} onPointerLeave={endPushToTalk} onContextMenu={(e) => e.preventDefault()} className={"mt-5 flex min-h-20 w-full select-none touch-none items-center justify-center rounded-2xl px-4 py-5 text-base font-black text-white shadow-lg " + (recording ? "bg-red-700" : "bg-[#082b43]") + (!canTalk ? " opacity-40" : "")}>
                {recording ? "🔴 STO REGISTRANDO · RILASCIA PER TERMINARE" : "🎙️ TIENI PREMUTO PER PARLARE"}
              </button>
              {!canTalk && <p className="mt-3 text-center text-xs text-cyan-800">Apri prima una conversazione per preparare un vocale nella chat.</p>}
              {recordingError && <p role="status" className="mt-3 rounded-xl bg-sky-50 p-3 text-xs leading-relaxed text-sky-950">{recordingError}</p>}
              <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-500">Questa è la modalità PTT per messaggi vocali. La trasmissione walkie‑talkie in diretta tra due telefoni richiede ancora chiamata WebRTC, segnalazione e server TURN: non è attiva in questa versione.</p>
            </div>
          </div>}
          {copied && <p role="status" className="mt-3 text-center text-xs font-semibold text-cyan-800">{copied}</p>}
        </div>
        <footer className="flex items-center justify-between border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500"><span>Strumenti locali · nessun messaggio inviato automaticamente</span><button type="button" onClick={onClose} className="rounded-full bg-[#082b43] px-4 py-2 font-bold text-white">Fine</button></footer>
      </section>
    </div>
  );
}
