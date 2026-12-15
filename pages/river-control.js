import Head from "next/head";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import UltronAiWorkspace from "../components/UltronAiWorkspace";

const FUNCTION_URL = process.env.NEXT_PUBLIC_SUPABASE_URL + "/functions/v1/river-control-api";

const applications = [
  { slug: "riverspendshop", name: "RiverSpendShop", subtitle: "Marketplace e negozio", icon: "🛍️", href: "/" },
  { slug: "spacesignals", name: "SpaceSignals", subtitle: "Messaggi e community", icon: "✉️", href: "/riverspace-signals" },
  { slug: "scrollchat", name: "ScrollChat", subtitle: "Social, video e chat", icon: "💬", href: "/scrollchat" },
  { slug: "riverssai", name: "RiverSSAI / Ultron", subtitle: "Intelligenza artificiale", icon: "🧠", href: "/river-ai" },
  { slug: "rivervps", name: "RiverVPS", subtitle: "Infrastruttura e server virtuali", icon: "🖥️", href: "/rivervps" },
  { slug: "riverpay", name: "RiverPay", subtitle: "Pagamenti e checkout", icon: "💳", href: "/riversspay" },
  { slug: "riverbank", name: "RiverBank", subtitle: "Registro e contabilità", icon: "🏦", href: "/riverssbank" }
];

const tasks = {
  riverspendshop: [
    ["Crea una promozione", "Prepara una promozione con titolo, descrizione, prodotti, sconto e anteprima."],
    ["Cambia la facciata", "Rivedi la schermata iniziale, colori, immagini e disposizione."],
    ["Modifica i pulsanti", "Rivedi testi, forma, colore, posizione e azione dei pulsanti."],
    ["Aggiungi una funzione", "Proponi e prepara una nuova funzione per il negozio."],
    ["Prodotti e categorie", "Modifica schede prodotto, categorie, foto e filtri."],
    ["Altro", "Analizza la mia richiesta e proponi come realizzarla."]
  ],
  spacesignals: [
    ["Cambia la facciata", "Rivedi schermata, intestazione, colori e immagini."],
    ["Modifica i pulsanti", "Modifica testi, icone, posizione e azioni dei pulsanti."],
    ["Chat e conversazioni", "Migliora messaggi, elenco chat, notifiche e scorrimento."],
    ["Foto e video", "Migliora caricamento, visualizzazione e invio di file."],
    ["Aggiungi una funzione", "Proponi e prepara una nuova funzione per SpaceSignals."],
    ["Altro", "Analizza la mia richiesta e proponi come realizzarla."]
  ],
  scrollchat: [
    ["Cambia la facciata", "Rivedi schermata iniziale, colori, immagini e layout."],
    ["Modifica i pulsanti", "Cambia testo, icona, forma, posizione e azione dei pulsanti."],
    ["Aggiungi una nuova opzione", "Progetta e prepara una nuova opzione o funzione di ScrollChat."],
    ["Video e feed", "Modifica feed, scorrimento, video e suggerimenti."],
    ["Profilo e impostazioni", "Modifica profilo, menu e impostazioni."],
    ["Altro", "Analizza la mia richiesta e proponi come realizzarla."]
  ],
  riverssai: [
    ["Migliora Ultron", "Aggiungi capacità, strumenti e competenze a RiverSSAI/Ultron."],
    ["Collega un'app", "Prepara il collegamento operativo a un'app RiverSpend."],
    ["Modifica la facciata", "Rivedi interfaccia, pulsanti e conversazione."],
    ["Memoria e conoscenza", "Progetta memoria, contesto e gestione delle conoscenze."],
    ["Altro", "Analizza la mia richiesta e proponi come realizzarla."]
  ]
};

const modules = [
  { id: "rivercode", name: "RiverCode", description: "Codice, repository, versioni e modifiche in anteprima.", tasks: ["Esamina il codice", "Prepara una modifica", "Controlla versioni e differenze"] },
  { id: "riverdatabase", name: "RiverDatabase", description: "Struttura dati, tabelle, backup e verifiche.", tasks: ["Esamina struttura dati", "Progetta una tabella", "Pianifica backup e ripristino"] },
  { id: "rivercloud", name: "RiverCloud", description: "Archiviazione, file, caricamenti riprendibili e capacità.", tasks: ["Progetta archivio file", "Analizza spazio e traffico", "Pianifica upload di grandi dimensioni"] },
  { id: "rivervps", name: "RiverVPS", description: "Macchine virtuali, host, risorse, reti e infrastruttura proprietaria.", tasks: ["Apri pannello RiverVPS", "Progetta host di laboratorio", "Esamina architettura e sicurezza"], href: "/rivervps" },
  { id: "riverdeploy", name: "RiverDeploy", description: "Build, anteprime, test, pubblicazioni e rollback.", tasks: ["Controlla una build", "Prepara anteprima", "Pianifica rilascio"] },
  { id: "riversecurity", name: "RiverSecurity", description: "Autenticazione, ruoli, permessi, audit e protezione segreti.", tasks: ["Verifica permessi", "Esamina sicurezza", "Prepara un controllo"] },
  { id: "rivermonitor", name: "RiverMonitor", description: "Stato dei servizi, errori, prestazioni e disponibilità.", tasks: ["Controlla stato servizi", "Analizza errori", "Prepara monitoraggio"] },
  { id: "riverapi", name: "RiverAPI", description: "Connessioni tra app, provider, webhook e servizi esterni.", tasks: ["Esamina collegamenti", "Progetta endpoint", "Verifica webhook"] },
  { id: "riverpay", name: "RiverPay", description: "Checkout e orchestrazione pagamenti. Le transazioni reali richiedono un PSP o partner autorizzato.", tasks: ["Progetta checkout Shop", "Aggiungi metodi supportati", "Verifica stato pagamento", "Prepara campagna RS Spons"], href: "/riversspay" },
  { id: "riverbank", name: "RiverBank", description: "Registro contabile, saldi riconciliati e movimenti. Non è ancora un conto bancario né custodisce fondi.", tasks: ["Esamina registro contabile", "Progetta riconciliazione", "Analizza movimenti", "Progetta report entrate e uscite"], href: "/riverssbank" }
];

export default function RiverControl() {
  const [session, setSession] = useState(null);
  const [apps, setApps] = useState([]);
  const [operations, setOperations] = useState([]);
  const [selectedApp, setSelectedApp] = useState("");
  const [selectedTask, setSelectedTask] = useState("");
  const [instruction, setInstruction] = useState("");
  const [status, setStatus] = useState("Pannello pronto. Verifica automatica del collegamento in corso...");
  const [busy, setBusy] = useState(false);
  const [activeModule, setActiveModule] = useState(null);
  const [moduleTask, setModuleTask] = useState("");

  const selectedApplication = applications.find((app) => app.slug === selectedApp);
  const taskOptions = useMemo(() => tasks[selectedApp] || [], [selectedApp]);
  const registeredApp = apps.find((app) => app.slug === selectedApp);

  async function load(token) {
    const response = await fetch(FUNCTION_URL, { headers: { Authorization: "Bearer " + token } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Collegamento al registro RiverControl non riuscito.");
    setApps(data.apps || []);
    setOperations(data.operations || []);
    setStatus("Registro collegato · " + (data.apps || []).length + " applicazioni presenti");
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      const current = data?.session;
      setSession(current || null);
      if (!current?.access_token) {
        setStatus("Pannello disponibile. Le azioni amministrative attendono la sessione RiverSpend autorizzata.");
        return;
      }
      try { await load(current.access_token); } catch (error) { setStatus(error.message); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => {
      if (!alive) return;
      setSession(current || null);
      if (current?.access_token) load(current.access_token).catch((error) => setStatus(error.message));
      else {
        setApps([]);
        setOperations([]);
        setStatus("Pannello disponibile. Sessione amministrativa non presente: invio comandi in pausa.");
      }
    });
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  function chooseApp(slug) {
    setSelectedApp(slug);
    setSelectedTask("");
    setInstruction("");
  }

  function chooseTask(label, detail) {
    setSelectedTask(label);
    setInstruction(selectedApplication ? selectedApplication.name + ": " + detail : detail);
  }

  async function submit(event) {
    event.preventDefault();
    if (!session?.access_token || !instruction.trim() || busy) return;
    setBusy(true);
    setStatus("Registrazione del comando...");
    try {
      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({
          instruction: instruction.trim(),
          operation_type: selectedTask === "Crea una promozione" ? "change_request" : "change_request",
          app_id: registeredApp?.id || null
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Richiesta non registrata.");
      setInstruction("");
      setSelectedTask("");
      setStatus("Comando registrato nella coda. Ultron non lo ha ancora eseguito: il motore operativo è da collegare.");
      await load(session.access_token);
    } catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Head><title>RiverControl · Ultron | RiverSpend</title><meta name="description" content="Scegli un'applicazione e guida Ultron con comandi e opzioni in italiano." /></Head>
      <main style={{ minHeight: "100vh", background: "linear-gradient(160deg,#041c2b,#092d3b 55%,#071426)", color: "#e8fbff", padding: "20px 14px 48px" }}>
        <div style={{ maxWidth: 920, margin: "0 auto" }}>
          <a href="/app" style={{ color: "#65dfd0", textDecoration: "none" }}>← Le app RiverSpend</a>
          <header style={{ padding: "22px 0 16px" }}>
            <div style={{ color: "#eabf56", letterSpacing: 3, fontWeight: 800, fontSize: 12 }}>YOUR SHOP • YOUR FLOW</div>
            <h1 style={{ fontSize: "clamp(34px,7vw,50px)", margin: "8px 0" }}>RiverControl</h1>
            <p style={{ color: "#b7d1dc", lineHeight: 1.6, marginBottom: 0 }}>La cabina di regia. Scegli l'app: Ultron ti guiderà con le operazioni disponibili.</p>
          </header>

          <section style={{ ...panel, marginBottom: 20 }}>
            <strong>Stato del collegamento</strong>
            <p role="status" aria-live="polite" style={{ color: "#75e0cc", marginBottom: 0 }}>{status}</p>
          </section>

          <section style={{ marginBottom: 22 }}>
            <h2 style={heading}>1. Su quale applicazione vuoi lavorare?</h2>
            <div style={appGrid}>
              {applications.map((app) => (
                <button key={app.slug} type="button" onClick={() => chooseApp(app.slug)} aria-pressed={selectedApp === app.slug}
                  style={{ ...appTile, borderColor: selectedApp === app.slug ? "#69e4d0" : "#286273", background: selectedApp === app.slug ? "rgba(25,105,104,.48)" : "rgba(9,43,57,.8)" }}>
                  <span style={{ fontSize: 28 }}>{app.icon}</span>
                  <strong>{app.name}</strong>
                  <small style={muted}>{app.subtitle}</small>
                  <small style={{ color: selectedApp === app.slug ? "#75e0cc" : "#eabf56" }}>{selectedApp === app.slug ? "Selezionata" : "Seleziona"}</small>
                  {app.href && <a href={app.href} onClick={(event) => event.stopPropagation()} style={{ color: "#65dfd0", fontSize: 12, textDecoration: "none", marginTop: 2 }}>Apri applicazione ↗</a>}
                </button>
              ))}
            </div>
          </section>

          {selectedApplication && (
            <section style={{ ...panel, marginBottom: 22 }}>
              <div style={{ color: "#eabf56", fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>ULTRON · {selectedApplication.name.toUpperCase()}</div>
              <h2 style={{ ...heading, marginTop: 8 }}>2. Cosa vuoi fare?</h2>
              <p style={muted}>Scegli un'opzione. Puoi anche scrivere una richiesta diversa.</p>
              <div style={taskGrid}>
                {taskOptions.map(([label, detail]) => (
                  <button type="button" key={label} onClick={() => chooseTask(label, detail)}
                    style={{ ...taskButton, borderColor: selectedTask === label ? "#69e4d0" : "#397183", background: selectedTask === label ? "rgba(25,105,104,.5)" : "#071e2b" }}>
                    <strong>{label}</strong>
                    <span style={{ color: "#a9c5cf", fontSize: 12, lineHeight: 1.4 }}>{detail}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {selectedApplication && (
            <form onSubmit={submit} style={{ ...panel, marginBottom: 22 }}>
              <h2 style={{ ...heading, marginTop: 0 }}>3. Spiega a Ultron cosa desideri</h2>
              <p style={muted}>Puoi precisare colori, testi, posizione dei pulsanti, immagini o comportamento. Ultron dovrà mostrarti una proposta prima di applicare modifiche.</p>
              <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={4000} rows={5}
                placeholder={"Esempio: " + selectedApplication.name + ", cambia il colore del pulsante principale in turchese e spostalo in alto..."}
                style={{ ...field, resize: "vertical" }} disabled={!session} />
              <button type="submit" disabled={!session || busy || !instruction.trim()}
                style={{ ...primaryButton, opacity: !session || busy || !instruction.trim() ? .55 : 1 }}>
                {busy ? "Invio comando..." : "Invia comando a Ultron"}
              </button>
              {!session && <p style={{ color: "#eabf56", fontSize: 12, lineHeight: 1.5, marginBottom: 0 }}>Le opzioni sono consultabili. Per registrare il comando serve la sessione RiverSpend autorizzata già presente sul dispositivo; non viene aperto un nuovo login.</p>}
              <p style={{ color: "#9db9c5", fontSize: 12, lineHeight: 1.5, marginBottom: 0 }}>Stato attuale: il comando può essere registrato nella coda. La modifica reale dell'app, il collaudo e la pubblicazione automatica non sono ancora collegati.</p>
            </form>
          )}

          <section style={{ marginBottom: 24 }}>
            <h2 style={heading}>Intelligenza artificiale · Sala di lavoro</h2>
            <UltronAiWorkspace session={session} />
          </section>

          <section style={{ marginBottom: 24 }}>
            <h2 style={heading}>Moduli operativi · apri e lavora</h2>
            <p style={muted}>Tocca un modulo per aprire il suo spazio di lavoro. Le richieste vengono registrate; le azioni reali si attivano quando il motore corrispondente è collegato e verificato.</p>
            <div style={moduleGrid}>
              {modules.map((item) => <button key={item.id} type="button" onClick={() => { setSelectedApp(""); setSelectedTask(""); setActiveModule(item); setModuleTask(""); setInstruction(""); }} aria-expanded={activeModule?.id === item.id} style={{ ...moduleTile, color: "#effcff", textAlign: "left", cursor: "pointer", borderColor: activeModule?.id === item.id ? "#69e4d0" : "#286273", background: activeModule?.id === item.id ? "rgba(25,105,104,.48)" : "rgba(9,43,57,.65)" }}><strong>{item.name} ↗</strong><small style={muted}>{item.description}</small><small style={{ color: "#65dfd0" }}>{activeModule?.id === item.id ? "Aperto" : "Apri modulo"}</small></button>)}
            </div>
            {activeModule && <div style={{ ...panel, marginTop: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <h3 style={{ ...heading, marginBottom: 0 }}>{activeModule.name} · Area di lavoro</h3>
                <button type="button" onClick={() => setActiveModule(null)} style={{ ...taskButton, minHeight: 0, padding: "8px 12px", width: "auto" }}>Chiudi</button>
              </div>
              <p style={muted}>{activeModule.description}</p>
              <div style={taskGrid}>
                {activeModule.tasks.map((task) => <button key={task} type="button" onClick={() => { setModuleTask(task); setInstruction(activeModule.name + ": " + task + ". Analizza lo stato attuale, indica i file e i servizi coinvolti, prepara un piano verificabile e non applicare modifiche in produzione."); }} style={{ ...taskButton, borderColor: moduleTask === task ? "#69e4d0" : "#397183" }}><strong>{task}</strong><span style={muted}>Prepara richiesta per Ultron</span></button>)}
              </div>
              {activeModule.href && <a href={activeModule.href} style={{ display: "inline-block", marginTop: 14, color: "#65dfd0", textDecoration: "none" }}>Apri anche {activeModule.name} ↗</a>}
              {moduleTask && <p style={{ color: "#eabf56", fontSize: 13, marginBottom: 0 }}>Operazione selezionata: {moduleTask}. Descrivi il lavoro e invia la richiesta a Ultron.</p>}
              <form onSubmit={submit} style={{ marginTop: 16 }}>
                <label style={{ display: "block", color: "#d8edf2", fontSize: 13, fontWeight: 700, marginBottom: 7 }}>Richiesta per {activeModule.name}</label>
                <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={4} maxLength={4000} disabled={!session} placeholder={"Descrivi cosa vuoi fare in " + activeModule.name + "..."} style={{ ...field, resize: "vertical" }} />
                <button type="submit" disabled={!session || busy || !instruction.trim()} style={{ ...primaryButton, opacity: (!session || busy || !instruction.trim()) ? .55 : 1 }}>{busy ? "Invio..." : "Invia richiesta a Ultron"}</button>
              </form>
            </div>}
          </section>

          <section>
            <h2 style={heading}>Registro dei comandi</h2>
            {!session ? <p style={muted}>Il registro personale si caricherà con la sessione autorizzata.</p> : operations.length === 0 ? <p style={muted}>Nessun comando registrato.</p> : operations.map((op) => (
              <article key={op.id} style={{ ...tile, marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <strong>{op.instruction}</strong><span style={{ color: "#eabf56" }}>{op.status}</span>
                </div>
                <small style={{ color: "#9db9c5" }}>{new Date(op.created_at).toLocaleString("it-IT")}</small>
              </article>
            ))}
          </section>
        </div>
      </main>
    </>
  );
}

const panel = { border: "1px solid #286273", background: "rgba(9,43,57,.82)", borderRadius: 18, padding: 18 };
const heading = { fontSize: 21, margin: "0 0 14px" };
const muted = { color: "#b7d1dc", lineHeight: 1.5, fontSize: 13 };
const appGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 10 };
const appTile = { minHeight: 142, border: "1px solid", borderRadius: 15, padding: 14, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 7, color: "#effcff", textAlign: "left", cursor: "pointer" };
const taskGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10 };
const taskButton = { minHeight: 88, border: "1px solid", borderRadius: 12, padding: 13, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 7, color: "#effcff", textAlign: "left", cursor: "pointer" };
const moduleGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(135px,1fr))", gap: 9 };
const moduleTile = { border: "1px solid #286273", background: "rgba(9,43,57,.65)", borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 5 };
const tile = { border: "1px solid #286273", background: "rgba(9,43,57,.65)", borderRadius: 14, padding: 14 };
const field = { display: "block", width: "100%", boxSizing: "border-box", border: "1px solid #397183", borderRadius: 10, padding: 12, background: "#071e2b", color: "#effcff", fontSize: 16 };
const primaryButton = { marginTop: 14, width: "100%", border: 0, borderRadius: 12, padding: 15, background: "#62dfc9", color: "#052331", fontWeight: 900, fontSize: 16, cursor: "pointer" };
