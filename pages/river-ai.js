import { useEffect, useRef, useState } from "react";
import Head from "next/head";
import { supabase } from "../lib/supabase";
import { RS_LANGUAGES, RS_ACTIVE_LANGUAGES, rsT, rsInitialLanguage, rsSetLanguage } from "../lib/riverspend-i18n";

const STORAGE_KEY = "riverspend-river-ai-chat-v1";

export default function RiverAI() {
  const [access, setAccess] = useState("checking");
  const [deniedEmail, setDeniedEmail] = useState("");
  const [deniedReason, setDeniedReason] = useState("");
  const [token, setToken] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [messages, setMessages] = useState([]);
  const [storageKey, setStorageKey] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginSent, setLoginSent] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installMessage, setInstallMessage] = useState("");
  const [runtimeStatus, setRuntimeStatus] = useState("checking");
  const [runtimeInfo, setRuntimeInfo] = useState(null);
  const [selectedAgent, setSelectedAgent] = useState("nova");
  const [teamSize, setTeamSize] = useState(4);
  const endRef = useRef(null);
  const sendLock = useRef(false);
  const [novaSpeaking, setNovaSpeaking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [callMode, setCallMode] = useState(false);
  const [assistantName, setAssistantName] = useState("River");
  const [rsLanguage, setRsLanguage] = useState("it");
  const t = (key) => rsT(rsLanguage, key);
  useEffect(() => { setRsLanguage(rsInitialLanguage()); const sync=(e)=>setRsLanguage(e.detail?.language||rsInitialLanguage()); window.addEventListener("riverspend:language-change",sync); return ()=>window.removeEventListener("riverspend:language-change",sync); }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("riverssai-assistant-name");
      if (saved && saved.trim()) setAssistantName(saved.trim().slice(0, 24));
    } catch {}
  }, []);
  function renameAssistant() {
    const next = window.prompt("Come vuoi chiamare la tua assistente?", assistantName);
    if (next === null) return;
    const clean = next.trim().slice(0, 24) || "River";
    setAssistantName(clean);
    try { localStorage.setItem("riverssai-assistant-name", clean); } catch {}
  }
  const callModeRef = useRef(false);
  const messagesRef = useRef([]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  const recognitionRef = useRef(null);
  const speakingTimerRef = useRef(null);
  useEffect(() => () => { if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current); }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/river-ai/sw.js", { scope: "/river-ai", updateViaCache: "none" }).then(registration => registration.update()).catch(() => {});
    const onInstall = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => { setInstallPrompt(null); setInstallMessage("RiverSSAI 10.0 è stata installata sul dispositivo."); };
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onInstall); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  async function installApp() {
    if (!installPrompt) {
      setInstallMessage("Apri il menu ⋮ di Chrome e scegli “Installa app” oppure “Aggiungi a schermata Home”.");
      return;
    }
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallMessage(choice?.outcome === "accepted" ? "Installazione avviata." : "Installazione non completata. Puoi riprovare.");
    setInstallPrompt(null);
  }

  useEffect(() => {
    let alive = true;
    async function check() {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) console.warn("RiverSSAI session restore:", sessionError.message);
      if (!alive) return;
      if (!session?.access_token) {
        // Open access: no login required to use RiverSSAI.
        setToken("");
        const guestKey = STORAGE_KEY + ":guest";
        try {
          const parsed = JSON.parse(localStorage.getItem(guestKey) || "[]");
          if (Array.isArray(parsed)) setMessages(parsed.slice(-40));
        } catch {}
        setStorageKey(guestKey);
        setAccess("ready");
        try {
          const readinessResponse = await fetch("/api/river-ai/ready", { method: "GET", cache: "no-store" });
          const readiness = await readinessResponse.json().catch(() => ({}));
          if (alive) { setRuntimeStatus(readiness.ok === true ? "ready" : "unavailable"); setRuntimeInfo(readiness); }
        } catch {
          if (alive) { setRuntimeStatus("unavailable"); setRuntimeInfo(null); }
        }
        return;
      }
      try {
        const response = await fetch("/api/area-51/access", {
          method: "GET",
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
        if (!alive) return;
        // Open access: owner check no longer gates the assistant.
        if (!response.ok && response.status >= 500) throw new Error("Verifica dei permessi non disponibile.");
        const key = `${STORAGE_KEY}:${session.user.id}`;
        let saved = [];
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || "[]");
          if (Array.isArray(parsed)) saved = parsed.slice(-40);
        } catch {}
        setMessages(saved);
        setStorageKey(key);
        setToken(session.access_token); setAccountEmail(session.user.email || "account collegato");
        setAccess("ready");
        try {
          const readinessResponse = await fetch("/api/river-ai/ready", {
            method: "GET",
            headers: { Authorization: "Bearer " + session.access_token },
            cache: "no-store"
          });
          const readiness = await readinessResponse.json().catch(() => ({}));
          if (alive) { setRuntimeStatus(readiness.ok === true ? "ready" : "unavailable"); setRuntimeInfo(readiness); }
        } catch {
          if (alive) { setRuntimeStatus("unavailable"); setRuntimeInfo(null); }
        }
      } catch {
        if (alive) setAccess("error");
      }
    }
    check();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => check());
    return () => { alive = false; subscription?.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40))); } catch {}
    }
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, storageKey]);

  async function signOutAndRetry() {
    try { await supabase.auth.signOut(); } catch {}
    setDeniedEmail("");
    setDeniedReason("");
    setLoginSent(false);
    setError("");
    setAccess("login");
  }

  async function requestLogin(event) {
    event?.preventDefault();
    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || loginBusy) return;
    setLoginBusy(true);
    setError("");
    setLoginSent(false);
    try {
      const { error: authError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { emailRedirectTo: window.location.origin + "/river-ai" }
      });
      if (authError) throw authError;
      setLoginSent(true);
    } catch (err) {
      setError(err.message || "Non riesco a inviare il link di accesso.");
    } finally {
      setLoginBusy(false);
    }
  }

  function pickNaturalVoice() {
    const voices = window.speechSynthesis.getVoices();
    const italian = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("it"));
    if (!italian.length) return null;
    let saved = null;
    try { saved = localStorage.getItem("riverssai-voice-name"); } catch {}
    if (saved) { const found = italian.find((v) => v.name === saved); if (found) return found; }
    const score = (v) => {
      let n = 0;
      if (/natural|neural|premium|enhanced/i.test(v.name)) n += 50;
      if (/google/i.test(v.name)) n += 40;
      if (/elsa|alice|federica|isabella|female|donna/i.test(v.name)) n += 20;
      if (!v.localService) n += 10;
      return n;
    };
    return italian.slice().sort((a, b) => score(b) - score(a))[0];
  }

  function cycleVoice() {
    if (!("speechSynthesis" in window)) return;
    const italian = window.speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith("it"));
    if (!italian.length) { setError("Nessuna voce italiana sul dispositivo."); return; }
    const current = pickNaturalVoice();
    const idx = italian.findIndex((v) => current && v.name === current.name);
    const next = italian[(idx + 1) % italian.length];
    try { localStorage.setItem("riverssai-voice-name", next.name); } catch {}
    setVoiceOn(true);
    window.speechSynthesis.cancel();
    const hello = new SpeechSynthesisUtterance("Ciao, sono " + assistantName + ". Questa è la mia nuova voce: " + next.name + ".");
    hello.lang = "it-IT"; hello.voice = next; hello.rate = 0.98; hello.pitch = 1.02;
    window.speechSynthesis.speak(hello);
  }

  function speakNova(text, force = false) {
    if ((!voiceOn && !force) || typeof window === "undefined" || !("speechSynthesis" in window)) { if (callModeRef.current) startListening(true); return; }
    const clean = String(text || "")
      .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/[#>`_]/g, " ")
      .replace(/\|/g, ", ").replace(/\s+/g, " ").trim().slice(0, 1200);
    if (!clean) return;
    window.speechSynthesis.cancel();
    const voice = pickNaturalVoice();
    const sentences = clean.match(/[^.!?…]+[.!?…]*/g) || [clean];
    sentences.forEach((sentence, i) => {
      const utterance = new SpeechSynthesisUtterance(sentence.trim());
      utterance.lang = "it-IT";
      utterance.rate = 0.98;
      utterance.pitch = 1.02;
      utterance.voice = voice;
      if (i === 0) utterance.onstart = () => setNovaSpeaking(true);
      if (i === sentences.length - 1) {
        utterance.onend = () => { setNovaSpeaking(false); if (callModeRef.current) startListening(true); };
        utterance.onerror = () => { setNovaSpeaking(false); if (callModeRef.current) startListening(true); };
      }
      window.speechSynthesis.speak(utterance);
    });
  }

  function toggleVoice() {
    if (novaSpeaking && "speechSynthesis" in window) { window.speechSynthesis.cancel(); setNovaSpeaking(false); return; }
    const next = !voiceOn;
    setVoiceOn(next);
    if (!next && "speechSynthesis" in window) { window.speechSynthesis.cancel(); setNovaSpeaking(false); }
    if (next && "speechSynthesis" in window) {
      const hello = new SpeechSynthesisUtterance("Ciao, sono " + assistantName + ". Ora ho una voce.");
      hello.lang = "it-IT";
      window.speechSynthesis.speak(hello);
    }
  }

  function startListening(autoSend = false) {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setError("Il riconoscimento vocale non è supportato da questo browser. Usa Chrome."); return; }
    try { recognitionRef.current?.stop(); } catch {}
    const recognition = new Recognition();
    recognition.lang = "it-IT";
    recognition.interimResults = true;
    let finalText = "";
    recognition.onresult = (event) => {
      finalText = Array.from(event.results).map((r) => r[0].transcript).join(" ");
      setInput(finalText);
    };
    recognition.onend = () => {
      setListening(false);
      if (autoSend && callModeRef.current && finalText.trim()) sendText(finalText.trim());
      else if (autoSend && callModeRef.current) startListening(true);
    };
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    try { recognition.start(); } catch { setListening(false); }
  }

  function toggleListening() {
    if (listening) { recognitionRef.current?.stop(); return; }
    startListening(false);
  }

  function toggleCall() {
    const next = !callMode;
    setCallMode(next);
    callModeRef.current = next;
    if (next) {
      setVoiceOn(true);
      setError("");
      startListening(true);
    } else {
      try { recognitionRef.current?.stop(); } catch {}
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setListening(false);
      setNovaSpeaking(false);
    }
  }

  async function send(event) {
    event?.preventDefault();
    return sendText(input.trim());
  }

  async function sendText(text) {
    if (!text || busy || sendLock.current || access !== "ready") return;
    sendLock.current = true;
    const next = [...messagesRef.current, { role: "user", content: text }].slice(-16);
    setMessages(next);
    setInput("");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/river-ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: next, agent: selectedAgent, teamSize, assistantName, language: rsLanguage, stream: selectedAgent === "nova", ceoCode: sessionStorage.getItem("riverssai-ceo-code") || "" })
      });
      let data;
      if (response.ok && (response.headers.get("content-type") || "").includes("text/event-stream") && response.body) {
        setMessages((current) => [...current, { role: "assistant", content: "" }].slice(-40));
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamed = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            try {
              const event = JSON.parse(line.slice(5).trim());
              if (event.token) {
                streamed += event.token;
                const snapshot = streamed;
                setMessages((current) => current.map((m, i) => i === current.length - 1 ? { ...m, content: snapshot } : m));
              }
              if (event.done) data = { answer: event.answer || streamed };
            } catch {}
          }
        }
        data = data || { answer: streamed };
        setNovaSpeaking(true);
        if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current);
        speakingTimerRef.current = setTimeout(() => setNovaSpeaking(false), 1900);
        speakNova(data.answer, callModeRef.current);
        return;
      }
      data = await response.json();
      if (!response.ok) throw new Error(data.error || "River AI non disponibile.");
      setNovaSpeaking(true);
      if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = setTimeout(() => setNovaSpeaking(false), 1900);
      setMessages((current) => [...current, { role: "assistant", content: data.answer }].slice(-40));
      speakNova(data.answer, callModeRef.current);
    } catch (err) {
      setError(err.message || "Errore di connessione.");
    } finally {
      sendLock.current = false;
      setBusy(false);
    }
  }

  function newChat() {
    if (!window.confirm("Vuoi iniziare una nuova conversazione? La cronologia salvata su questo dispositivo verrà cancellata.")) return;
    setMessages([]);
    setError("");
  }

  return (
    <>
    <Head><title>RiverSSAI · River</title><meta name="description" content="RiverSSAI 10.0: Nova, i tre comandanti River e la rete dei 30 specialisti."/><meta name="apple-mobile-web-app-capable" content="yes"/><meta name="apple-mobile-web-app-title" content="RiverSSAI 10.0"/><link rel="icon" href="/icons/river-ssai-192.png" type="image/png"/><link rel="apple-touch-icon" href="/icons/river-ssai-192.png"/></Head>
    <main className="river-ai-app">
      <section className="river-ai-shell">
        <header className="river-ai-header">
          <img src="/icons/river-ssai-192.png" alt="Nova RiverSSAI" width="52" height="52" style={{width:52,height:52,borderRadius:16,background:"#071a2d",border:"1px solid #20c9ef",objectFit:"cover"}}/>
          <div className="river-ai-brand" style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:21,fontWeight:800 }}>{assistantName} <button type="button" onClick={() => { const code = window.prompt("Parola codice CEO (solo Maurizio):"); if (code) { sessionStorage.setItem("riverssai-ceo-code", code); alert("Codice CEO salvato per questa sessione. River ti riconoscerà come CEO Maurizio."); } }} title="Riconoscimento CEO" style={{border:0,background:"transparent",cursor:"pointer",fontSize:14,padding:2}}>👑</button><button type="button" onClick={renameAssistant} title="Rinomina la tua assistente" style={{border:0,background:"transparent",cursor:"pointer",fontSize:14,padding:2}}>✏️</button></div>
            <div style={{ fontSize:12,opacity:.85 }}>{accountEmail ? "Account: " + accountEmail : "Ospite · accedi per riconoscimento CEO"}</div>
          </div>
          <select value={rsLanguage} aria-label={t("language")} title={t("riverAnswersIn")} onChange={(e)=>{setRsLanguage(e.target.value);rsSetLanguage(e.target.value);}} style={{border:"1px solid #55e6ff",borderRadius:11,padding:"9px 6px",background:"#071a2d",color:"#b9f5ff",fontWeight:800,maxWidth:118}}>{RS_LANGUAGES.map(([code,label])=><option key={code} value={code}>{label}{RS_ACTIVE_LANGUAGES.includes(code)?"":" · "+t("comingSoon")}</option>)}</select>
          <button onClick={installApp} style={{ border:"1px solid #f5d77a",borderRadius:11,padding:"9px 11px",background:"#f5d77a",color:"#12343b",fontWeight:800 }}>Installa app</button>
          <a href="/area-51" style={{ border:"1px solid #d9b65c",borderRadius:11,padding:"9px 11px",background:"rgba(217,182,92,.12)",color:"#f5d77a",fontWeight:800,textDecoration:"none",fontSize:13 }}>◈ Area 51</a>
          <a href="/river-ai/umpsd" style={{ border:"1px solid #55e6ff",borderRadius:11,padding:"9px 11px",background:"rgba(85,230,255,.12)",color:"#b9f5ff",fontWeight:800,textDecoration:"none",fontSize:13 }}>UMPSD 20.0</a>
          <button onClick={newChat} disabled={access!=="ready" || busy} style={{ border:"1px solid #ffffff66",borderRadius:11,padding:"9px 11px",background:"transparent",color:"#fff",fontWeight:700 }}>Nuova chat</button>
        </header>
        
        <section aria-label="Piani RiverSSAI" className="river-plans">
          <div className="river-plans-heading"><strong>SCEGLI LA POTENZA DI RIVERSSAI</strong><span>Quattro livelli · un unico ecosistema AI</span></div>
          <div className="river-plans-grid">
            {[
              {name:"BRONZE",tone:"#b97843",desc:"Accesso essenziale a Nova e agli strumenti base."},
              {name:"SILVER",tone:"#aebdca",desc:"Più capacità operative e specialisti."},
              {name:"GOLD",tone:"#e7bd48",desc:"Coordinamento avanzato e strumenti estesi."},
              {name:"DIAMOND",tone:"#62d9ef",desc:"Livello completo per flussi di lavoro intensivi."}
            ].map((plan)=><article className="river-plan-card" key={plan.name} style={{"--plan-tone":plan.tone}}>
              <div className="river-plan-gem"></div><h3>{plan.name}</h3><p>{plan.desc}</p><small>Prezzo e limiti da definire · non ancora attivo</small>
            </article>)}
          </div>
          <div className="river-plans-note">I piani RiverSSAI sono indipendenti dai piani VIVA Delivery. Le funzioni saranno abilitate solo dopo il collegamento e il collaudo dei servizi.</div>
        </section>

        {installMessage && <div role="status" style={{padding:"10px 18px",background:"#fff8df",color:"#72510a",fontSize:13}}>{installMessage}</div>}
        {access === "checking" ? <div style={{padding:24}}>Verifica accesso amministratore…</div> :
         access === "login" ? <div style={{padding:24}}>
          <h2 style={{marginTop:0,color:"#075766"}}>Accesso amministratore</h2>
          <p>Inserisci l'indirizzo email del tuo account RiverSpend. Ti invieremo un link sicuro per entrare. Solo il proprietario autorizzato potrà usare RiverSSAI NUPM.</p>
          <form onSubmit={requestLogin} style={{display:"grid",gap:10,maxWidth:460}}>
            <input type="email" required autoComplete="email" value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} placeholder="La tua email RiverSpend" style={{width:"100%",boxSizing:"border-box",border:"1px solid #c7dfe1",borderRadius:12,padding:13,fontSize:16,color:"#173b42"}} />
            <button type="submit" disabled={loginBusy || !loginEmail.trim()} style={{border:0,borderRadius:12,padding:13,background:loginBusy?"#a9c8ca":"#087f89",color:"#fff",fontWeight:800}}>{loginBusy?"Invio in corso…":"Invia link di accesso"}</button>
          </form>
          {loginSent && <p role="status" style={{marginTop:14,padding:12,borderRadius:12,background:"#effaf5",color:"#166534"}}>Link inviato. Apri l'email sullo stesso dispositivo e completa l'accesso; poi River AI si aprirà automaticamente.</p>}
          <p style={{fontSize:12,color:"#63818a",marginTop:16}}>L'accesso è gestito da Supabase. Non inserire qui password o chiavi API.</p>
         </div> :
         access === "denied" ? <div style={{padding:24}}><h2>Accesso non autorizzato</h2><p>Questa assistente è riservata esclusivamente al proprietario RiverSpend.</p>{deniedEmail && <p style={{fontSize:14,color:"#47656e"}}>Account collegato in questo browser: <strong>{deniedEmail}</strong>{deniedReason === "wrong-account" ? ". Non è l'account proprietario." : ". La sessione non è più valida."}</p>}<button type="button" onClick={signOutAndRetry} style={{border:0,borderRadius:12,padding:"13px 18px",background:"#087f89",color:"#fff",fontWeight:800,cursor:"pointer"}}>Esci e accedi con l'account CEO</button></div> :
         access === "error" ? <div role="alert" style={{padding:24}}><h2>Verifica temporaneamente non disponibile</h2><p>Non posso confermare i permessi in questo momento. Riprova tra poco.</p></div> :
         <>
          <div role="status" aria-live="polite" style={{padding:"10px 18px",background:runtimeStatus==="ready"?"#effaf5":"#fff8e6",color:runtimeStatus==="ready"?"#166534":"#805b13",fontSize:13,borderBottom:"1px solid #e3eeee"}}>
            {runtimeStatus==="checking" ? "Verifica collegamento con il motore Nova…" : runtimeStatus==="ready" ? "✓ Motore RiverSSAI raggiungibile e pronto." : "⚠ Motore RiverSSAI non ancora raggiungibile dalla versione web."}
          </div>
          {runtimeInfo && <section aria-label="Stato motori RiverSSAI" style={{padding:"12px 18px",background:"#071a2b",color:"#e5f7ff",borderBottom:"1px solid #173b58"}}>
            <div style={{fontSize:11,fontWeight:900,letterSpacing:1.2,color:"#70eaff",marginBottom:8}}>MOTORI RILEVATI DAL CORE</div>
            <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
              {(Array.isArray(runtimeInfo.providers) ? runtimeInfo.providers : [{id:runtimeInfo.provider || "core",configured:true,model:runtimeInfo.model || "modello"}]).map((provider)=><div key={provider.id} style={{border:"1px solid "+(provider.configured?"#2d9e8d":"#536578"),background:provider.configured?"#0b3c3a":"#182b3d",borderRadius:10,padding:"7px 10px",minWidth:90}}>
                <div style={{fontSize:11,fontWeight:800,textTransform:"uppercase"}}>{provider.id}</div>
                <div style={{fontSize:10,color:provider.configured?"#8ef0c2":"#a8b8c8"}}>{provider.configured?"Configurato":"Non configurato"}</div>
                <div style={{fontSize:9,color:"#b6c8d8",marginTop:3,overflowWrap:"anywhere"}}>{provider.model || "modello non dichiarato"}</div>
              </div>)}
            </div>
            <div style={{fontSize:10,color:"#9db6c9",marginTop:8}}>Configurazione dichiarata dal runtime; non equivale a un test di inferenza riuscito per ogni motore.</div>
          </section>}
          <div className="nova-chat-hint">Nova coordina la rete RiverSSAI. Le azioni esterne richiedono la tua approvazione.</div>
          <div style={{padding:"9px 14px",borderBottom:"1px solid #e3eeee",display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            <label htmlFor="river-agent" style={{fontWeight:800,color:"#075766"}}>Agente operativo</label>
            <select id="river-agent" value={selectedAgent} onChange={e=>setSelectedAgent(e.target.value)} style={{flex:1,minWidth:190,border:"1px solid #c7dfe1",borderRadius:11,padding:10,background:"#fff",color:"#173b42",fontSize:14}}>
              <option value="nova">🌊 {assistantName} · Coordinatrice</option>
              <option value="team">⚡ Squadra Ultra · gruppo coordinato</option>
              <option value="tech">💻 River Tech · Programmazione</option>
              <option value="design">🎨 River Design · Immagini e video</option>
              <option value="robotics">🤖 River Robotics · Droidi e 3D</option>
              <option value="science">🧪 River Science · Calcoli e ricerca</option>
              <option value="memory">🧠 River Memory · Archivio e conoscenza</option>
              <option value="control">🛡️ River Control · Verifiche e sicurezza</option>
              <option value="business">🏢 River Business · Strategia e gestione</option>
              <option value="finance">💰 River Finance · Budget e finanza</option>
              <option value="markets">📊 River Markets · Mercati e token</option>
              <option value="payments">💳 River Payments · Pagamenti e protezione</option>
              <option value="data">📈 River Data · Dati e analisi</option>
              <option value="ai">🧠 River AI Lab · Modelli e apprendimento</option>
              <option value="cloud">☁️ River Cloud · Infrastruttura cloud</option>
              <option value="cyber">🔐 River Cyber · Difesa informatica</option>
              <option value="quality">🧪 River Quality · Test e qualità</option>
              <option value="product">📦 River Product · Prodotto e roadmap</option>
              <option value="marketing">📣 River Marketing · Comunicazione</option>
              <option value="sales">🤝 River Sales · Vendite e partnership</option>
              <option value="support">💬 River Support · Assistenza clienti</option>
              <option value="legal">⚖️ River Legal · Norme e conformità</option>
              <option value="logistics">🚚 River Logistics · Spedizioni e consegne</option>
              <option value="supply">🏭 River Supply · Fornitori e scorte</option>
              <option value="automation">⚙️ River Automation · Processi automatici</option>
              <option value="research">🔬 River Research · Ricerca e fonti</option>
              <option value="content">✍️ River Content · Testi e contenuti</option>
              <option value="localization">🌍 River Localization · Lingue e mercati</option>
              <option value="accessibility">♿ River Access · Accessibilità</option>
              <option value="sustainability">🌱 River Ecology · Sostenibilità</option>
              <option value="operations">🧭 River Operations · Organizzazione</option>
              <option value="documentation">📚 River Docs · Documentazione</option>
            </select>
            {selectedAgent === "team" && <select aria-label="Numero di agenti" value={teamSize} onChange={e=>setTeamSize(Number(e.target.value))} style={{border:"1px solid #c7dfe1",borderRadius:11,padding:10,background:"#fff",color:"#173b42",fontSize:14}}>
              <option value={2}>2 agenti + Nova</option>
              <option value={4}>4 agenti + Nova</option>
              <option value={8}>8 agenti + Nova</option>
              <option value={10}>10 specialisti + Nova</option>
              <option value={20}>20 specialisti + Nova</option>
              <option value={30}>30 specialisti + Nova</option>
            </select>}
          </div>
<section aria-label="Nucleo Nova RiverSSAI" className={busy ? "nova-core nova-chat-panel nova-core-working" : "nova-core nova-chat-panel"}>
          <div className={`nova-avatar-stage ${busy || novaSpeaking ? "nova-avatar-speaking" : ""}`} role="img" aria-label={busy || novaSpeaking ? "Nova sta parlando" : "Nova, assistente RiverSSAI 10.0"}>
            <div className="nova-avatar-aura"></div>
            <div className="nova-avatar-frame">
              <img src="/images/river-ssai-nova.jpg" alt="Nova, assistente RiverSSAI 10.0" />
              <span className="nova-avatar-mouth" aria-hidden="true"></span>
            </div>
            <span className="nova-hand nova-hand-left" aria-hidden="true">🤚</span>
            <span className="nova-hand nova-hand-right" aria-hidden="true">✋</span>
            {(novaSpeaking || listening) && <span className="nova-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>}
            <span className="nova-avatar-status">{callMode ? (listening ? "IN CHIAMATA · TI ASCOLTO" : busy ? "IN CHIAMATA · ELABORO" : "IN CHIAMATA · PARLA") : busy ? "NOVA · STA ELABORANDO" : novaSpeaking ? "NOVA · STA PARLANDO" : "NOVA · ONLINE"}</span>
          </div>
          <div className="nova-core-title">{busy ? "NOVA · ELABORAZIONE IN CORSO" : "NOVA · NUCLEO INTELLIGENTE"}</div>
          <div className="nova-core-subtitle">{busy ? "Analisi della richiesta · coordinamento degli specialisti · preparazione risposta" : "Il centro di regia di RiverSSAI"}</div>
          <div className="nova-core-network"><span>RIVER A1B2</span><i></i><span>RIVER A2C4</span><i></i><span>RIVER B2D5</span><i></i><span>30 SPECIALISTI</span></div>
        </section>
          <div className="river-ai-messages">
            {messages.length === 0 && <div style={{maxWidth:560,margin:"32px auto",textAlign:"center"}}>
              <h2 style={{margin:"10px 0 6px",color:"#0369a1"}}>Ciao, sono {assistantName}.</h2>
              <p style={{lineHeight:1.6,color:"#56737a"}}>Sono {assistantName}, coordinatrice di RiverSSAI. Puoi rinominarmi con la matita in alto: ognuno mi chiama come vuole. Posso coinvolgere gli specialisti più adatti, organizzare il lavoro e aiutarti a verificare ogni passaggio del progetto RiverSpend.</p>
              <div style={{display:"flex",flexWrap:"wrap",gap:8,justifyContent:"center",marginTop:14}}>
                {["Briefing di oggi","Controlla lo stato dei servizi","Panoramica dell'ecosistema RiverSpend","Delega a due specialisti: come migliorare SpaceSignals?","Crea un'immagine di un fiume azzurro al tramonto","Crea un videogioco: acchiappa le gocce","Crea un video animato sul fiume RiverSpend","Crea una canzone su RiverSpend con base musicale"].map((q)=><button key={q} type="button" onClick={()=>sendText(q)} style={{border:"1px solid #bae6fd",borderRadius:999,padding:"9px 14px",background:"#f0f9ff",color:"#0369a1",fontSize:13,fontWeight:700,cursor:"pointer"}}>{q}</button>)}
              </div>
            </div>}
            {messages.map((message,index)=><div key={index} className={message.role === "assistant" ? "nova-message nova-message-assistant" : "nova-message nova-message-user"} style={{display:"flex",justifyContent:message.role==="user"?"flex-end":"flex-start",alignItems:"flex-end",gap:8,margin:"12px 0"}}>
              {message.role === "assistant" && <div className="nova-message-avatar"><img src="/images/river-ssai-nova.jpg" alt="Nova" /></div>}
              <div style={{maxWidth:"88%",padding:"12px 14px",borderRadius:16,background:message.role==="user"?"linear-gradient(135deg,#38bdf8,#0284c7)":"#f0f9ff",color:message.role==="user"?"#fff":"#0c2d3f",whiteSpace:"pre-wrap",lineHeight:1.55,overflowWrap:"anywhere"}}>{message.content.split(/(```html-(?:game|video|song)[\s\S]*?```|!\[[^\]]*\]\(https:[^)]+\))/g).map((part, partIndex) => {
                if (part.startsWith("```html-")) {
                  const kind = part.slice(7, 12);
                  const code = part.replace(/^```html-(?:game|video|song)/, "").replace(/```$/, "").trim();
                  const h = kind.startsWith("video") ? 360 : kind.startsWith("song") ? 240 : 420;
                  return <iframe key={partIndex} title="Creazione RiverSSAI" sandbox="allow-scripts" srcDoc={code} style={{width:"100%",minWidth:280,height:h,border:"2px solid #38bdf8",borderRadius:14,background:"#000",display:"block",margin:"8px 0"}} />;
                }
                const img = part.match(/^!\[([^\]]*)\]\((https:[^)]+)\)$/);
                if (img) return <img key={partIndex} src={img[2]} alt={img[1] || "Immagine RiverSSAI"} loading="lazy" style={{width:"100%",maxWidth:520,borderRadius:14,display:"block",margin:"8px 0"}} />;
                return part.split(/(\*\*[^*]+\*\*)/g).map((sub, subIndex) => sub.startsWith("**") && sub.endsWith("**") ? <strong key={partIndex + "-" + subIndex}>{sub.slice(2, -2)}</strong> : <span key={partIndex + "-" + subIndex}>{sub}</span>);
              })}</div>
            </div>)}
            {busy && <div style={{color:"#54757b",fontSize:13,padding:8}}>River AI sta pensando…</div>}
            <div ref={endRef}/>
          </div>
          {error && <div role="alert" style={{margin:"0 16px 10px",padding:12,borderRadius:12,background:"#fff3f0",color:"#9a3412",fontSize:13}}>{error}</div>}
          <form onSubmit={send} className="river-ai-composer" style={{flexDirection:"column",alignItems:"stretch",gap:8}}>
            <div style={{display:"flex",gap:8,alignItems:"center"}}>
              <button type="button" onClick={toggleVoice} aria-pressed={voiceOn} title={voiceOn ? "Disattiva voce Nova" : "Attiva voce Nova"} style={{border:"1px solid #c7dfe1",borderRadius:12,padding:"10px 12px",background:voiceOn?"#0284c7":"#fff",color:voiceOn?"#fff":"#075766",fontWeight:800,cursor:"pointer"}}>{voiceOn ? "🔊" : "🔇"}</button>
              <button type="button" onClick={cycleVoice} title="Cambia voce: prova le voci italiane del dispositivo" style={{border:"1px solid #bae6fd",borderRadius:12,padding:"10px 12px",background:"#f0f9ff",color:"#0369a1",fontWeight:800,cursor:"pointer"}}>🎙️</button>
              <button type="button" onClick={toggleCall} aria-pressed={callMode} title={callMode ? "Chiudi chiamata con Nova" : "Chiama Nova"} style={{border:"1px solid #bae6fd",borderRadius:12,padding:"10px 12px",background:callMode?"#dc2626":"#0284c7",color:"#fff",fontWeight:800,cursor:"pointer"}}>{callMode ? "📵" : "📞"}</button>
              <button type="button" onClick={toggleListening} aria-pressed={listening} title="Parla con Nova" style={{border:"1px solid #c7dfe1",borderRadius:12,padding:"10px 12px",background:listening?"#b91c1c":"#fff",color:listening?"#fff":"#075766",fontWeight:800,cursor:"pointer"}}>🎤</button>
              <span style={{fontSize:12,color:"#0369a1",fontWeight:700}}>{callMode ? "In chiamata" : listening ? "Ti ascolto…" : voiceOn ? "Voce attiva" : ""}</span>
            </div>
            <div style={{display:"flex",gap:8,alignItems:"flex-end"}}>
              <textarea value={input} onChange={e=>setInput(e.target.value)} placeholder={listening ? "…" : t("askRiver")} rows={1} maxLength={4000} disabled={busy} className="river-ai-input"/>
              <button type="submit" disabled={busy || !input.trim()} className="river-ai-send">{busy ? "…" : "↑"}</button>
            </div>
          </form>
         </>}
      </section>
    </main>

    <style jsx global>{`
      .nova-chat-hint {
        padding: 8px 14px; text-align: center; background: #effafa;
        border-bottom: 1px solid #dceeee; color: #52727a; font-size: 11px; line-height: 1.4;
      }

      .nova-avatar-stage { position:relative; width:100%; min-height:142px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px; isolation:isolate; }
      .nova-avatar-aura { position:absolute; width:142px; height:118px; border-radius:50%; background:radial-gradient(ellipse,#39d8ff55 0%,#1d91c633 48%,transparent 72%); filter:blur(8px); animation:nova-aura-breathe 3.2s ease-in-out infinite; }
      .nova-avatar-frame { position:relative; z-index:1; width:118px; height:118px; overflow:hidden; border-radius:24px; border:2px solid #e8c66b; background:#061b32; box-shadow:0 0 0 3px #55dfff35,0 0 25px #20c9ef55,0 8px 22px #0007; animation:nova-robot-idle 3.8s ease-in-out infinite; }
      .nova-avatar-frame img { display:block; width:100%; height:100%; object-fit:cover; }
      .nova-avatar-mouth { position:absolute; left:42%; top:39.5%; width:17%; height:2.2%; border-radius:50% 50% 60% 60%; background:#03101e; box-shadow:0 0 4px #51dfff99; transform:scaleY(.7); transform-origin:center; }
      .nova-avatar-speaking .nova-avatar-frame { animation:nova-robot-talk 1.15s ease-in-out infinite; }
      .nova-avatar-speaking .nova-avatar-mouth { animation:nova-mouth-talk .22s ease-in-out infinite alternate; }
      .nova-avatar-status { position:relative; z-index:2; color:#f3d88e; font-size:9px; font-weight:900; letter-spacing:1.6px; text-shadow:0 1px 5px #001; }
      .nova-message-avatar { width:36px; height:36px; flex:0 0 36px; overflow:hidden; border-radius:11px; border:1px solid #d5b65e; background:#061b32; box-shadow:0 0 9px #20c9ef44; }
      .nova-message-avatar img { width:100%; height:100%; display:block; object-fit:cover; }
      @keyframes nova-robot-idle { 0%,100% { transform:translateY(0) rotate(0); } 50% { transform:translateY(-3px) rotate(-.6deg); } }
      @keyframes nova-robot-talk { 0%,100% { transform:translateY(0) rotate(0) scale(1); } 50% { transform:translateY(-3px) rotate(.6deg) scale(1.015); } }
      @keyframes nova-mouth-talk { from { transform:scaleY(.7); } to { transform:scaleY(3.1); } }
      @keyframes nova-aura-breathe { 0%,100% { opacity:.55; transform:scale(.94); } 50% { opacity:1; transform:scale(1.08); } }
      .nova-chat-panel {
        min-height: 178px; padding: 8px 12px 12px; border-bottom: 1px solid #d5eaec;
        background: radial-gradient(ellipse at 50% 20%,#e6fbff 0%,#f7fcfd 68%,#fff 100%);
        color: #123d49;
      }
        padding: 8px 12px 12px; border-bottom: 1px solid #d5eaec;
        background: radial-gradient(ellipse at 50% 20%,#e6fbff 0%,#f7fcfd 68%,#fff 100%);
        color: #123d49;
      }
      .nova-chat-panel .nova-orb-stage { height: 118px; width: min(100%,240px); }
      .nova-chat-panel .nova-orb { width: 76px; height: 76px; }
      .nova-chat-panel .nova-orb-label { font-size: 14px; letter-spacing: 2px; }
      .nova-chat-panel .nova-halo-one { width: 112px; height: 112px; }
      .nova-chat-panel .nova-halo-two { width: 132px; height: 132px; }
      .nova-chat-panel .nova-orbit { width: 166px; height: 60px; }
      .nova-chat-panel .nova-core-title { color: #087f89; font-size: 14px; }
      .nova-chat-panel .nova-core-subtitle { color: #42636c; font-size: 12px; }
      .nova-chat-panel .nova-core-network { margin-top: 8px; color: #8a6a20; }
      .nova-core {
        position: relative; overflow: hidden; isolation: isolate;
        display: flex; flex-direction: column; align-items: center; text-align: center;
        padding: 18px 14px 22px; color: #eafcff;
        background: radial-gradient(ellipse at 50% 34%, #155a70 0%, #09283e 48%, #061523 100%);
        border-bottom: 1px solid #1c6174;
      }
      .nova-orb-stage { position: relative; width: min(100%, 300px); height: 190px; display: grid; place-items: center; }
      .nova-orb {
        position: relative; z-index: 2; width: 112px; height: 112px; border-radius: 50%;
        display: grid; place-items: center; overflow: hidden;
        background: radial-gradient(circle at 32% 25%, #f0ffff 0%, #69eaff 13%, #138ba9 42%, #07324e 75%, #031421 100%);
        border: 2px solid #9af4ff; box-shadow: 0 0 22px #36dff0, 0 0 58px #0aaacb88, inset -12px -14px 25px #00101e99;
      }
      .nova-orb-label { position: relative; z-index: 3; color: white; font-size: 19px; font-weight: 900; letter-spacing: 3px; text-shadow: 0 1px 9px #001d35; }
      .nova-orb-shine { position: absolute; width: 52px; height: 24px; top: 17px; left: 19px; border-radius: 50%; background: #eaffff99; filter: blur(9px); transform: rotate(-28deg); }
      .nova-orb-pulse { position: absolute; inset: 9px; border: 1px solid #b8fbff99; border-radius: 50%; animation: nova-pulse 3s ease-in-out infinite; }
      .nova-orb-halo { position: absolute; border: 1px solid #50eaff55; border-radius: 50%; }
      .nova-halo-one { width: 158px; height: 158px; box-shadow: 0 0 24px #1ac9e833; }
      .nova-halo-two { width: 184px; height: 184px; border-style: dashed; opacity: .7; }
      .nova-orbit { position: absolute; width: 220px; height: 82px; border: 1px solid #70eaff99; border-radius: 50%; }
      .nova-orbit-one { transform: rotate(-24deg); }
      .nova-orbit-two { transform: rotate(55deg); border-color: #e7c96a88; }
      .nova-core-working .nova-orb { animation: nova-glow 1.8s ease-in-out infinite; }
      .nova-core-working .nova-orbit-one { animation: nova-spin 5s linear infinite; }
      .nova-core-title { color: #75efff; font-size: 17px; font-weight: 900; letter-spacing: 1.4px; }
      .nova-core-subtitle { margin-top: 6px; color: #d7f7ff; font-size: 14px; }
      .nova-core-network { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 7px; margin-top: 13px; color: #f1d98d; font-size: 10px; font-weight: 800; letter-spacing: .5px; }
      .nova-core-network i { width: 17px; height: 1px; background: #58dcec; }
      .river-plans { padding: 18px; background: linear-gradient(180deg,#f3fbfc,#fff); border-bottom: 1px solid #d5eaec; }
      .river-plans-heading { display: flex; flex-direction: column; gap: 5px; text-align: center; color: #123d49; margin-bottom: 14px; }
      .river-plans-heading strong { font-size: 17px; letter-spacing: .5px; }
      .river-plans-heading span { font-size: 12px; color: #557781; }
      .river-plans-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 10px; }
      .river-plan-card { min-width: 0; padding: 14px 11px; border: 1px solid color-mix(in srgb,var(--plan-tone) 65%, white); border-top: 4px solid var(--plan-tone); border-radius: 15px; background: linear-gradient(155deg,#fff,#f1f8fa); box-shadow: 0 5px 15px #0a40500d; }
      .river-plan-gem { width: 25px; height: 25px; margin: 0 auto 8px; background: var(--plan-tone); transform: rotate(45deg) scale(.82); border-radius: 5px; box-shadow: 0 0 13px color-mix(in srgb,var(--plan-tone) 45%, transparent); }
      .river-plan-card h3 { margin: 0 0 7px; text-align: center; color: #183e49; font-size: 14px; letter-spacing: 1px; }
      .river-plan-card p { min-height: 48px; margin: 0 0 9px; color: #42636c; font-size: 12px; line-height: 1.45; }
      .river-plan-card small { display: block; color: #6a7e83; font-size: 10px; line-height: 1.35; }
      .river-plans-note { margin-top: 13px; padding: 10px 12px; border-radius: 10px; background: #e9f6f7; color: #42636c; font-size: 11px; line-height: 1.5; }
      @keyframes nova-spin { to { transform: rotate(336deg); } }
      @keyframes nova-pulse { 50% { transform: scale(1.13); opacity: .35; } }
      @keyframes nova-glow { 50% { filter: brightness(1.3); box-shadow: 0 0 32px #36dff0, 0 0 72px #0aaacb99; } }
      @media (prefers-reduced-motion: reduce) {
        .nova-orb-pulse, .nova-core-working .nova-orb, .nova-core-working .nova-orbit-one { animation: none !important; }
      }
      @media (max-width: 700px) {
        .river-plans-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
        .river-plan-card p { min-height: 0; }
      }
      @media (max-width: 380px) {
        .river-plans { padding: 14px 10px; }
        .river-plans-grid { gap: 7px; }
        .river-plan-card { padding: 11px 8px; }
        .nova-core-network { font-size: 9px; }
      }
      @media (max-width: 600px) {
        .river-ai-header {
          flex-wrap: wrap;
          align-items: center;
          gap: 8px !important;
          padding: 14px !important;
        }
        .river-ai-header .river-ai-brand {
          flex: 1 1 calc(100% - 58px) !important;
          min-width: 0;
        }
        .river-ai-header > button,
        .river-ai-header > a {
          flex: 1 1 0;
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
          padding: 8px 6px !important;
          font-size: 12px !important;
          line-height: 1.25;
          text-align: center;
          overflow-wrap: anywhere;
        }
      }

      html, body, #__next { min-height:100%; margin:0; }
      body { background:#fff !important; }
      .river-ai-app { min-height:100dvh; height:100dvh; box-sizing:border-box; padding:0; background:#fff; color:#202a35; font-family:Arial,Helvetica,sans-serif; }
      .river-ai-shell { width:100%; max-width:1120px; height:100dvh; min-height:100dvh; margin:0 auto; display:flex; flex-direction:column; overflow:hidden; background:#fff; border:0; border-radius:0; box-shadow:none; }
      .river-ai-header { flex:0 0 auto; display:flex; align-items:center; gap:11px; padding:12px 16px; background:#fff; color:#17212b; border-bottom:1px solid #e8edf0; }
      .river-ai-header img { width:42px !important; height:42px !important; border-radius:50% !important; background:#081d2b !important; }
      .river-ai-brand > div:first-child { font-size:17px !important; color:#18232e; }
      .river-ai-brand > div:last-child { color:#71808d; font-size:11px !important; }
      .river-ai-header button, .river-ai-header a { font-size:11px !important; padding:8px 9px !important; border-radius:10px !important; }
      .river-plans { display:none !important; }
      .nova-chat-hint { padding:7px 12px; text-align:center; background:#f7fafb; color:#657782; font-size:11px; border-bottom:1px solid #edf1f3; }
      .river-ai-shell > [role=status] { padding:6px 12px !important; font-size:10px !important; }
      .river-ai-shell section[aria-label="Stato motori RiverSSAI"] { padding:8px 12px !important; }
      .river-ai-shell section[aria-label="Stato motori RiverSSAI"] > div:last-child { display:none; }
      .river-ai-shell > div[style*="padding:9px 14px"] { flex:0 0 auto; padding:7px 12px !important; background:#fff; }
      .river-ai-shell > div[style*="padding:9px 14px"] label { font-size:12px; }
      .river-ai-shell > div[style*="padding:9px 14px"] select { padding:8px !important; font-size:12px !important; }
      .nova-chat-panel { flex:0 0 auto; min-height:0; padding:5px 10px 8px; background:#fff; border-bottom:1px solid #eef1f3; color:#172b37; }
      .nova-chat-panel .nova-avatar-stage { min-height:64px; gap:2px; }
      .nova-chat-panel .nova-avatar-frame { width:54px; height:54px; border-radius:14px; }
      .nova-chat-panel .nova-avatar-status { font-size:8px; letter-spacing:1px; }
      .nova-chat-panel .nova-core-title { color:#0284c7; font-size:11px; letter-spacing:1px; }
      .nova-chat-panel .nova-core-subtitle { display:none; }
      .nova-chat-panel .nova-core-network { display:none; }
      .river-ai-messages { flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:22px clamp(12px,3vw,40px) 28px; background:linear-gradient(180deg,#f7fcff,#fff 30%); }
      .river-ai-messages > div[style*="justifyContent"] { margin:15px 0 !important; }
      .river-ai-messages > div[style*="justifyContent"] > div { max-width:min(94%,840px) !important; padding:14px 18px !important; border-radius:20px !important; font-size:16px; line-height:1.65 !important; box-shadow:0 2px 10px #0284c714; }
      .nova-message-assistant > div:last-child { border:1px solid #e0f2fe; }
      .nova-message-user > div { border-bottom-right-radius:6px !important; }
      .nova-message-assistant > div:last-child { border-bottom-left-radius:6px !important; }
      .river-ai-composer { flex:0 0 auto; display:flex; align-items:flex-end; gap:9px; margin:10px clamp(10px,3vw,28px) max(12px,env(safe-area-inset-bottom)); padding:10px; border:1px solid #bae6fd; border-radius:26px; background:#fff; box-shadow:0 8px 28px #0284c71f; }
      .river-ai-input { flex:1; min-width:0; min-height:48px; max-height:140px; resize:vertical; box-sizing:border-box; border:1px solid #d6dfe4; border-radius:24px; padding:13px 17px; font:15px Arial,sans-serif; color:#172b37; outline:none; background:#f8fafb; }
      .river-ai-input:focus { border-color:#38bdf8; box-shadow:0 0 0 3px #38bdf822; }
      .river-ai-send { width:48px; height:48px; flex:0 0 48px; border:0; border-radius:50%; background:linear-gradient(135deg,#38bdf8,#0284c7); color:white; font-size:25px; font-weight:700; display:grid; place-items:center; }
      .river-ai-send:disabled { background:#c5d2d6; }
      @media(min-width:700px) { .river-ai-shell { border-left:1px solid #edf0f2; border-right:1px solid #edf0f2; } .river-ai-messages { padding-left:48px; padding-right:48px; } }
      /* Chat a tutto schermo: testate compatte, spazio alla conversazione */
      .river-ai-header { padding:7px 12px !important; }
      .river-ai-header img { width:32px !important; height:32px !important; }
      .river-ai-brand > div:first-child { font-size:15px !important; }
      .river-ai-brand > div:last-child { display:none; }
      .river-ai-shell > [role=status] { display:none !important; }
      .river-ai-shell section[aria-label="Stato motori RiverSSAI"] { display:none !important; }
      .nova-chat-hint { display:none !important; }
      .river-ai-shell > div[style*="padding:9px 14px"] { padding:5px 12px !important; }
      .nova-chat-panel { padding:2px 10px 4px !important; }
      .nova-chat-panel .nova-avatar-stage { min-height:40px !important; }
      .nova-chat-panel .nova-avatar-frame { width:38px !important; height:38px !important; border-radius:11px !important; }
      .nova-chat-panel .nova-avatar-status { display:none; }
      .nova-chat-panel .nova-core-title { font-size:10px !important; }
      .river-ai-input { min-height:56px !important; font-size:16px !important; padding:15px 18px !important; }
      .river-ai-messages { padding-top:14px !important; }
      /* Nova viva: respiro, gesti, onda vocale */
      .nova-avatar-frame { animation:nova-alive 3.6s ease-in-out infinite !important; }
      .nova-avatar-speaking .nova-avatar-frame { animation:nova-talk-alive .9s ease-in-out infinite !important; }
      @keyframes nova-alive { 0%,100% { transform:translateY(0) rotate(0deg) scale(1); } 30% { transform:translateY(-3px) rotate(-1.2deg) scale(1.02); } 65% { transform:translateY(1px) rotate(1.2deg) scale(1.01); } }
      @keyframes nova-talk-alive { 0%,100% { transform:translateY(0) rotate(-1.6deg) scale(1.03); } 50% { transform:translateY(-5px) rotate(1.6deg) scale(1.06); } }
      .nova-hand { position:absolute; z-index:3; bottom:6px; font-size:20px; filter:drop-shadow(0 2px 4px #0006); opacity:.95; }
      .nova-hand-left { left:calc(50% - 52px); transform-origin:bottom center; animation:nova-wave-left 2.8s ease-in-out infinite; }
      .nova-hand-right { right:calc(50% - 52px); transform-origin:bottom center; animation:nova-wave-right 2.8s ease-in-out infinite; }
      .nova-avatar-speaking .nova-hand-left { animation-duration:.8s; }
      .nova-avatar-speaking .nova-hand-right { animation-duration:.8s; }
      @keyframes nova-wave-left { 0%,100% { transform:rotate(8deg) translateY(0); } 50% { transform:rotate(-22deg) translateY(-6px); } }
      @keyframes nova-wave-right { 0%,100% { transform:rotate(-8deg) translateY(0); } 50% { transform:rotate(22deg) translateY(-6px); } }
      .nova-wave { position:absolute; z-index:3; bottom:-2px; left:50%; transform:translateX(-50%); display:flex; gap:3px; align-items:flex-end; height:16px; }
      .nova-wave i { width:4px; border-radius:2px; background:#0ea5e9; animation:nova-wave-bar .7s ease-in-out infinite; }
      .nova-wave i:nth-child(2) { animation-delay:.12s; } .nova-wave i:nth-child(3) { animation-delay:.24s; }
      .nova-wave i:nth-child(4) { animation-delay:.36s; } .nova-wave i:nth-child(5) { animation-delay:.48s; }
      @keyframes nova-wave-bar { 0%,100% { height:5px; } 50% { height:16px; } }
      @media(max-width:600px) {
        .river-ai-header { padding:9px 11px; gap:7px; flex-wrap:nowrap; }
        .river-ai-header .river-ai-brand { flex:1 1 auto !important; }
        .river-ai-header > button, .river-ai-header > a { flex:0 0 auto; min-width:0; padding:7px !important; font-size:10px !important; }
        .river-ai-header > a[href="/river-ai/umpsd"] { display:none; }
        .river-ai-header img { width:36px !important; height:36px !important; }
        .river-ai-messages { padding:12px 12px 18px; }
      }
    `}</style>
    </>
  );
}
