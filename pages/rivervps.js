import Head from "next/head";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

const API = "/api/rivervps";

export default function RiverVPS() {
  const [session, setSession] = useState(null);
  const [data, setData] = useState(null);
  const [name, setName] = useState("rivercloud-test");
  const [vcpu, setVcpu] = useState("2");
  const [memoryMb, setMemoryMb] = useState("2048");
  const [diskGb, setDiskGb] = useState("20");
  const [busy, setBusy] = useState(false);
  const pendingRequest = useRef(null);
  const [message, setMessage] = useState("Verifica della sessione amministrativa in corso.");

  async function load(token) {
    const response = await fetch(API, { headers: { Authorization: "Bearer " + token } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Registro RiverVPS non disponibile.");
    setData(body);
    setMessage("Collegamento amministrativo verificato. Modalità: solo coda di richieste.");
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const current = data?.session || null;
      setSession(current);
      if (current?.access_token) load(current.access_token).catch((error) => setMessage(error.message));
      else setMessage("Accedi con un account amministratore RiverSpend per visualizzare RiverVPS.");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => {
      if (!alive) return;
      setSession(current || null);
      if (current?.access_token) load(current.access_token).catch((error) => setMessage(error.message));
      else { setData(null); setMessage("Sessione non presente."); }
    });
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  async function requestProvision(event) {
    event.preventDefault();
    if (!session?.access_token || busy) return;
    setBusy(true);
    setMessage("Registrazione della richiesta...");
    const payload = { action: "provision", name, imageKey: "ubuntu-24.04-lts", vcpu: Number(vcpu), memoryMb: Number(memoryMb), diskGb: Number(diskGb) };
    const fingerprint = JSON.stringify(payload);
    if (!pendingRequest.current || pendingRequest.current.fingerprint !== fingerprint) {
      pendingRequest.current = { fingerprint, key: crypto.randomUUID() };
    }
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
          "Idempotency-Key": pendingRequest.current.key,
        },
        body: JSON.stringify(payload)
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Richiesta non registrata.");
      pendingRequest.current = null;
      setMessage(body.message || "Richiesta accodata.");
      await load(session.access_token);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Head><title>RiverVPS · RiverSpend</title><meta name="description" content="Pannello di controllo del progetto RiverVPS." /></Head>
      <main style={styles.main}>
        <div style={styles.wrap}>
          <a href="/river-control" style={styles.back}>← RiverControl</a>
          <div style={styles.brand}>RIVERSPEND INFRASTRUCTURE</div>
          <h1 style={styles.title}>RiverVPS</h1>
          <p style={styles.lead}>La nostra piattaforma per macchine virtuali, risorse, reti e infrastruttura.</p>

          <section style={styles.status} aria-live="polite">
            <strong>Stato del control plane</strong>
            <p style={{ margin: "8px 0 0", color: "#b8e9df" }}>{message}</p>
            {data && <small style={styles.muted}>Modalità tecnica: {data.mode}. Provisioning effettivo: disabilitato.</small>}
          </section>

          <div style={styles.grid}>
            <Metric label="Host registrati" value={data?.hosts?.length ?? "—"} />
            <Metric label="Istanze registrate" value={data?.instances?.length ?? "—"} />
            <Metric label="Job in coda" value={data?.jobs?.filter((job) => ["queued","claimed","running"].includes(job.status)).length ?? "—"} />
          </div>

          <section style={styles.panel}>
            <h2 style={styles.h2}>Richiedi una VPS di laboratorio</h2>
            <p style={styles.muted}>La richiesta viene soltanto registrata. Non verrà creata alcuna macchina finché non sarà disponibile un host fisico RiverVPS e non sarà collaudato il relativo agente.</p>
            <form onSubmit={requestProvision} style={styles.form}>
              <label style={styles.label}>Nome server
                <input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={30} pattern="[A-Za-z0-9][A-Za-z0-9-]{1,29}" required style={styles.input} />
              </label>
              <label style={styles.label}>Immagine
                <input value="Ubuntu 24.04 LTS (prevista)" readOnly style={styles.input} />
              </label>
              <div style={styles.grid}>
                <label style={styles.label}>vCPU
                  <select value={vcpu} onChange={(e) => setVcpu(e.target.value)} style={styles.input}>
                    <option value="1">1</option><option value="2">2</option>
                  </select>
                </label>
                <label style={styles.label}>RAM
                  <select value={memoryMb} onChange={(e) => setMemoryMb(e.target.value)} style={styles.input}>
                    <option value="512">512 MB</option><option value="1024">1 GB</option><option value="2048">2 GB</option><option value="4096">4 GB</option>
                  </select>
                </label>
                <label style={styles.label}>Disco
                  <select value={diskGb} onChange={(e) => setDiskGb(e.target.value)} style={styles.input}>
                    <option value="10">10 GB</option><option value="20">20 GB</option><option value="40">40 GB</option>
                  </select>
                </label>
              </div>
              <button disabled={!session?.access_token || busy || !data} style={styles.button}>{busy ? "Invio..." : "Registra richiesta di laboratorio"}</button>
            </form>
            <p style={styles.warning}>Attenzione: questa funzione non avvia VM e non consuma risorse di hosting. Inserisce solo una richiesta nella coda privata.</p>
          </section>

          <section style={styles.panel}>
            <h2 style={styles.h2}>Host RiverVPS</h2>
            {data?.hosts?.length ? data.hosts.map((host) => <div key={host.id} style={styles.item}><strong>{host.name}</strong><span>{host.status} · {host.hypervisor}</span></div>) : <p style={styles.muted}>Nessun host fisico è ancora registrato.</p>}
          </section>
          <section style={styles.panel}>
            <h2 style={styles.h2}>Richieste e attività</h2>
            {data?.jobs?.length ? data.jobs.map((job) => <div key={job.id} style={styles.item}><strong>{job.action}</strong><span>{job.status} · {new Date(job.created_at).toLocaleString("it-IT")}</span></div>) : <p style={styles.muted}>Nessuna richiesta registrata.</p>}
          </section>
          <p style={styles.footer}>RiverVPS è in fase di costruzione. Nessuna offerta commerciale, SLA o disponibilità pubblica è attiva.</p>
        </div>
      </main>
    </>
  );
}

function Metric({ label, value }) {
  return <div style={styles.metric}><strong>{value}</strong><span>{label}</span></div>;
}

const styles = {
  main: { minHeight: "100vh", background: "radial-gradient(circle at top right,#12465a 0,#071c2b 48%,#04121f 100%)", color: "#e9f8fc", padding: "24px 16px 56px" },
  wrap: { maxWidth: 900, margin: "0 auto" },
  back: { color: "#72dfcf", textDecoration: "none" },
  brand: { marginTop: 28, color: "#e8bf60", fontWeight: 800, letterSpacing: 2, fontSize: 11 },
  title: { fontSize: "clamp(42px,8vw,64px)", margin: "6px 0", letterSpacing: -2 },
  lead: { color: "#b4ccd6", lineHeight: 1.6, maxWidth: 650 },
  status: { border: "1px solid #286273", background: "rgba(8,42,57,.8)", borderRadius: 16, padding: 18, margin: "22px 0" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 12, margin: "14px 0" },
  metric: { background: "rgba(12,48,63,.85)", border: "1px solid #245567", borderRadius: 14, padding: 16, display: "flex", flexDirection: "column", gap: 5 },
  panel: { background: "rgba(7,31,45,.92)", border: "1px solid #245567", borderRadius: 16, padding: 18, marginTop: 16 },
  h2: { margin: "0 0 10px", fontSize: 21 },
  muted: { color: "#a9c1cb", lineHeight: 1.55, fontSize: 14 },
  form: { display: "grid", gap: 14, marginTop: 16 },
  label: { display: "grid", gap: 7, color: "#d9eef2", fontSize: 14 },
  input: { width: "100%", boxSizing: "border-box", padding: "12px 13px", color: "#effcff", background: "#0a2636", border: "1px solid #356779", borderRadius: 9, fontSize: 16 },
  button: { border: 0, borderRadius: 10, padding: 14, background: "#b9e8d9", color: "#082b35", fontWeight: 800, fontSize: 15 },
  warning: { color: "#eacb80", fontSize: 13, lineHeight: 1.5, marginBottom: 0 },
  item: { display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "12px 0", borderBottom: "1px solid #234553", fontSize: 14 },
  footer: { color: "#809ba6", fontSize: 12, marginTop: 24, lineHeight: 1.5 }
};
