import Head from "next/head";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const FUNCTION_URL = process.env.NEXT_PUBLIC_SUPABASE_URL + "/functions/v1/river-control-api";

const applications = [
  ["RiverSpendShop", "Marketplace e negozio"],
  ["SpaceSignals", "Messaggistica e community"],
  ["ScrollChat", "Social e video"],
  ["RiverSSAI", "Intelligenza artificiale Nova"]
];

const modules = [
  ["RiverCode", "Codice, file e versioni"],
  ["RiverDatabase", "Dati, utenti e archivi"],
  ["RiverCloud", "Server e archiviazione"],
  ["RiverDeploy", "Pubblicazione di siti e app"],
  ["RiverSecurity", "Accessi e protezione"],
  ["RiverMonitor", "Stato, errori e verifiche"],
  ["RiverAPI", "Collegamenti tra servizi"]
];

export default function RiverControl() {
  const [session, setSession] = useState(null);
  const [apps, setApps] = useState([]);
  const [operations, setOperations] = useState([]);
  const [appId, setAppId] = useState("");
  const [instruction, setInstruction] = useState("");
  const [type, setType] = useState("change_request");
  const [status, setStatus] = useState("Pannello pronto. Verifica automatica del collegamento in corso...");
  const [busy, setBusy] = useState(false);

  async function load(token) {
    const response = await fetch(FUNCTION_URL, { headers: { Authorization: "Bearer " + token } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Collegamento al registro RiverControl non riuscito.");
    setApps(data.apps || []);
    setOperations(data.operations || []);
    setStatus("Collegamento al registro RiverControl attivo · " + (data.apps || []).length + " applicazioni registrate");
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      const current = data?.session;
      setSession(current || null);
      if (!current?.access_token) {
        setStatus("Pannello disponibile. Le funzioni amministrative si attiveranno quando sarà presente la sessione RiverSpend autorizzata.");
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
        setStatus("Pannello sempre disponibile. Sessione amministrativa non presente: comandi in pausa.");
      }
    });
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!session?.access_token || !instruction.trim() || busy) return;
    setBusy(true);
    setStatus("Invio richiesta...");
    try {
      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ instruction: instruction.trim(), operation_type: type, app_id: appId || null })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Richiesta non registrata.");
      setInstruction("");
      setStatus("Richiesta registrata. Il motore di esecuzione non è ancora collegato.");
      await load(session.access_token);
    } catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Head><title>RiverControl AI | RiverSpend</title><meta name="description" content="Cabina di regia RiverSpend per RiverSSAI e le applicazioni dell'ecosistema." /></Head>
      <main style={{ minHeight: "100vh", background: "linear-gradient(160deg,#041c2b,#092d3b 55%,#071426)", color: "#e8fbff", padding: "24px 16px 48px" }}>
        <div style={{ maxWidth: 900, margin: "0 auto" }}>
          <a href="/app" style={{ color: "#65dfd0", textDecoration: "none" }}>← Le app RiverSpend</a>
          <header style={{ padding: "24px 0 18px" }}>
            <div style={{ color: "#eabf56", letterSpacing: 3, fontWeight: 800, fontSize: 12 }}>YOUR SHOP • YOUR FLOW</div>
            <h1 style={{ fontSize: "clamp(34px,7vw,52px)", margin: "8px 0" }}>RiverControl</h1>
            <p style={{ color: "#b7d1dc", lineHeight: 1.6 }}>La cabina di regia dell'ecosistema. Un solo pannello per controllare applicazioni, codice, database, cloud e pubblicazioni.</p>
          </header>

          <section style={{ border: "1px solid #286273", background: "rgba(9,43,57,.8)", borderRadius: 18, padding: 18, marginBottom: 20 }}>
            <strong>Stato del sistema</strong>
            <p role="status" aria-live="polite" style={{ color: "#75e0cc", marginBottom: 0 }}>{status}</p>
          </section>

          <section style={{ marginBottom: 24 }}>
            <h2>Applicazioni da amministrare</h2>
            <div style={grid}>
              {applications.map(([name, description]) => {
                const registered = apps.some((app) => app.name === name || app.display_name === name);
                return <article key={name} style={tile}><strong>{name}</strong><p style={muted}>{description}</p><small style={{ color: registered ? "#75e0cc" : "#eabf56" }}>{registered ? "Registrata nel database" : "Integrazione progressiva"}</small></article>;
              })}
            </div>
          </section>

          <section style={{ marginBottom: 24 }}>
            <h2>Moduli RiverControl</h2>
            <div style={grid}>
              {modules.map(([name, description]) => <article key={name} style={tile}><strong>{name}</strong><p style={muted}>{description}</p><small style={{ color: "#eabf56" }}>Da collegare e collaudare</small></article>)}
            </div>
          </section>

          <form onSubmit={submit} style={{ border: "1px solid #286273", background: "rgba(9,43,57,.8)", borderRadius: 18, padding: 18 }}>
            <h2 style={{ marginTop: 0 }}>Comandi a RiverSSAI</h2>
            <p style={muted}>Scrivi in italiano cosa vuoi realizzare. Per ora il sistema può registrare la richiesta quando è disponibile una sessione autorizzata; l'esecuzione automatica di modifiche e deploy è ancora da integrare.</p>
            <label style={{ display: "block", marginBottom: 8 }}>Applicazione</label>
            <select value={appId} onChange={(e) => setAppId(e.target.value)} style={field} disabled={!session}>
              <option value="">Seleziona un'applicazione</option>
              {apps.map((app) => <option key={app.id} value={app.id}>{app.display_name}</option>)}
            </select>
            <label style={{ display: "block", margin: "14px 0 8px" }}>Operazione</label>
            <select value={type} onChange={(e) => setType(e.target.value)} style={field} disabled={!session}>
              <option value="change_request">Modifica un'app</option><option value="edit_code">Modifica codice</option><option value="change_media">Cambia immagine o media</option><option value="create_app">Crea una nuova app</option><option value="create_site">Crea un sito internet</option><option value="add_language">Aggiungi una lingua</option><option value="configure_domain">Configura un dominio</option><option value="upload_media">Carica file o video</option>
            </select>
            <label style={{ display: "block", margin: "14px 0 8px" }}>Comando</label>
            <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={4000} rows={4} placeholder="Esempio: prepara il pannello di gestione di SpaceSignals..." style={{ ...field, resize: "vertical" }} disabled={!session} />
            <button disabled={!session || busy || !instruction.trim()} style={{ marginTop: 14, width: "100%", border: 0, borderRadius: 12, padding: 15, background: !session || busy ? "#526d78" : "#62dfc9", color: "#052331", fontWeight: 900, fontSize: 16 }}>{!session ? "Comandi in attesa del collegamento" : busy ? "Invio..." : "Registra richiesta"}</button>
            {!session && <p style={{ color: "#eabf56", fontSize: 12, lineHeight: 1.5, marginBottom: 0 }}>Non compare una schermata di accesso separata. Il pannello resta visibile; i comandi amministrativi rimangono in pausa finché non viene riconosciuta la sessione RiverSpend già autorizzata.</p>}
          </form>

          <section style={{ marginTop: 22 }}>
            <h2>Registro richieste</h2>
            {!session ? <p style={muted}>Il registro personale si caricherà automaticamente quando il collegamento autorizzato sarà disponibile.</p> : operations.length === 0 ? <p style={muted}>Nessuna richiesta registrata.</p> : operations.map((op) => <article key={op.id} style={{ border: "1px solid #286273", borderRadius: 14, padding: 14, marginBottom: 10, background: "rgba(9,43,57,.65)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><strong>{op.instruction}</strong><span style={{ color: "#eabf56", whiteSpace: "nowrap" }}>{op.status}</span></div><small style={{ color: "#9db9c5" }}>{new Date(op.created_at).toLocaleString("it-IT")}</small></article>)}
          </section>
        </div>
      </main>
    </>
  );
}

const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 };
const tile = { border: "1px solid #286273", background: "rgba(9,43,57,.7)", borderRadius: 14, padding: 16 };
const muted = { color: "#b7d1dc", lineHeight: 1.5, fontSize: 14 };
const field = { display: "block", width: "100%", boxSizing: "border-box", border: "1px solid #397183", borderRadius: 10, padding: 12, background: "#071e2b", color: "#effcff", fontSize: 16 };
