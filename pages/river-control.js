import Head from "next/head";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const FUNCTION_URL = process.env.NEXT_PUBLIC_SUPABASE_URL + "/functions/v1/river-control-api";

export default function RiverControl() {
  const [session, setSession] = useState(null);
  const [apps, setApps] = useState([]);
  const [operations, setOperations] = useState([]);
  const [appId, setAppId] = useState("");
  const [instruction, setInstruction] = useState("");
  const [type, setType] = useState("change_request");
  const [status, setStatus] = useState("Controllo sessione...");
  const [busy, setBusy] = useState(false);

  async function load(token) {
    const response = await fetch(FUNCTION_URL, { headers: { Authorization: "Bearer " + token } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Non riesco a leggere RiverControl.");
    setApps(data.apps || []);
    setOperations(data.operations || []);
    setStatus("Collegato a RiverDatabase · " + (data.apps || []).length + " applicazioni registrate");
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      const current = data?.session;
      setSession(current || null);
      if (!current?.access_token) {
        setStatus("Accedi prima con il tuo account RiverSpend autorizzato.");
        return;
      }
      try { await load(current.access_token); } catch (error) { setStatus(error.message); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => {
      if (!alive) return;
      setSession(current || null);
      if (current?.access_token) load(current.access_token).catch((error) => setStatus(error.message));
      else { setApps([]); setOperations([]); setStatus("Sessione terminata. Accedi nuovamente."); }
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
      setStatus("Richiesta registrata. Non è stata ancora eseguita.");
      await load(session.access_token);
    } catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Head><title>RiverControl AI | RiverSpend</title><meta name="description" content="Cabina di regia RiverSpend per richieste operative assistite da RiverSSAI." /></Head>
      <main style={{ minHeight: "100vh", background: "linear-gradient(160deg,#041c2b,#092d3b 55%,#071426)", color: "#e8fbff", padding: "24px 16px 48px" }}>
        <div style={{ maxWidth: 850, margin: "0 auto" }}>
          <a href="/app" style={{ color: "#65dfd0", textDecoration: "none" }}>← Le app RiverSpend</a>
          <header style={{ padding: "24px 0 18px" }}>
            <div style={{ color: "#eabf56", letterSpacing: 3, fontWeight: 800, fontSize: 12 }}>YOUR SHOP • YOUR FLOW</div>
            <h1 style={{ fontSize: "clamp(34px,7vw,52px)", margin: "8px 0" }}>RiverControl</h1>
            <p style={{ color: "#b7d1dc", lineHeight: 1.6 }}>La cabina di regia per impartire richieste a RiverSSAI e amministrare le applicazioni RiverSpend.</p>
          </header>
          <section style={{ border: "1px solid #286273", background: "rgba(9,43,57,.8)", borderRadius: 18, padding: 18, marginBottom: 16 }}>
            <strong>Collegamento</strong>
            <p role="status" aria-live="polite" style={{ color: "#75e0cc", marginBottom: 0 }}>{status}</p>
          </section>
          {!session ? <section style={{ border: "1px solid #496575", borderRadius: 18, padding: 18 }}>Per usare RiverControl devi prima accedere a RiverSpend con il tuo account autorizzato.</section> : <>
            <form onSubmit={submit} style={{ border: "1px solid #286273", background: "rgba(9,43,57,.8)", borderRadius: 18, padding: 18 }}>
              <h2 style={{ marginTop: 0 }}>Dai un comando a River</h2>
              <label style={{ display: "block", marginBottom: 8 }}>Applicazione</label>
              <select value={appId} onChange={(e) => setAppId(e.target.value)} style={field}>
                <option value="">Seleziona un'applicazione</option>
                {apps.map((app) => <option key={app.id} value={app.id}>{app.display_name}</option>)}
              </select>
              <label style={{ display: "block", margin: "14px 0 8px" }}>Cosa vuoi fare?</label>
              <select value={type} onChange={(e) => setType(e.target.value)} style={field}>
                <option value="change_request">Modifica un'app</option><option value="edit_code">Modifica codice</option><option value="change_media">Cambia immagine o media</option><option value="create_app">Crea una nuova app</option><option value="create_site">Crea un sito internet</option><option value="add_language">Aggiungi una lingua</option><option value="configure_domain">Configura un dominio</option><option value="upload_media">Carica file o video</option>
              </select>
              <label style={{ display: "block", margin: "14px 0 8px" }}>Scrivi il comando in italiano</label>
              <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={4000} rows={5} placeholder="Esempio: Cambia l'intestazione di ScrollChat e prepara un'anteprima..." style={{ ...field, resize: "vertical" }} />
              <button disabled={busy || !instruction.trim()} style={{ marginTop: 14, width: "100%", border: 0, borderRadius: 12, padding: 15, background: busy ? "#526d78" : "#62dfc9", color: "#052331", fontWeight: 900, fontSize: 16 }}>{busy ? "Invio..." : "Invia richiesta a RiverSSAI"}</button>
              <p style={{ color: "#b7d1dc", fontSize: 12, lineHeight: 1.5 }}>In questa prima versione la richiesta viene registrata in modo sicuro. Il motore che modifica file e pubblica siti non è ancora collegato: nessuna modifica viene eseguita automaticamente.</p>
            </form>
            <section style={{ marginTop: 20 }}>
              <h2>Le tue richieste</h2>
              {operations.length === 0 ? <p style={{ color: "#b7d1dc" }}>Nessuna richiesta registrata.</p> : operations.map((op) => <article key={op.id} style={{ border: "1px solid #286273", borderRadius: 14, padding: 14, marginBottom: 10, background: "rgba(9,43,57,.65)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><strong>{op.instruction}</strong><span style={{ color: "#eabf56", whiteSpace: "nowrap" }}>{op.status}</span></div><small style={{ color: "#9db9c5" }}>{new Date(op.created_at).toLocaleString("it-IT")}</small></article>)}
            </section>
          </>}
        </div>
      </main>
    </>
  );
}

const field = { display: "block", width: "100%", boxSizing: "border-box", border: "1px solid #397183", borderRadius: 10, padding: 12, background: "#071e2b", color: "#effcff", fontSize: 16 };
