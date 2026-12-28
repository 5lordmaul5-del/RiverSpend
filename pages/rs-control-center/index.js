import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export default function RSPC() {
  const [state, setState] = useState("Verifica accesso CEO…");
  const [data, setData] = useState(null);
  async function load(code) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) { setState("Ospite su questo dominio: accedi prima su RiverSpend con il tuo account CEO, poi torna qui e ricarica."); return; }
    const r = await fetch("/api/rspc/overview", { headers: { Authorization: "Bearer " + session.access_token, "x-ceo-code": code || sessionStorage.getItem("riverssai-ceo-code") || "" } });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) { setState(body.error || "Accesso negato."); return; }
    setData(body); setState("CEO verificato: " + body.ceo);
  }
  useEffect(() => { load(); }, []);
  const labels = { products: "🛒 Prodotti Shop", profiles: "👥 Profili", orders: "🧾 Ordini", scrollPosts: "📱 Post ScrollChat", conversations: "💬 Conversazioni SpaceSignals", messages: "✉️ Messaggi (solo conteggio)", statuses: "⭕ Stati", roles: "👑 Ruoli assegnati" };
  return (
    <main style={{ minHeight: "100vh", background: "#06202e", color: "#e8f7ff", fontFamily: "system-ui", padding: 20 }}>
      <h1 style={{ margin: "4px 0" }}>👑 RSPC · RiverSpend Panel Control</h1>
      <p style={{ opacity: .85 }}>{state}</p>
      <button onClick={() => { const code = window.prompt("Parola codice CEO (solo Maurizio):"); if (code) { sessionStorage.setItem("riverssai-ceo-code", code); load(code); } }}
        style={{ border: 0, borderRadius: 12, padding: "12px 16px", background: "#f5d77a", fontWeight: 800, cursor: "pointer" }}>👑 Inserisci parola codice CEO</button>
      {data && <>
        <h2>Servizi</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
          {data.services.map(s => <div key={s.name} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><strong>{s.name}</strong><div>{s.status === 200 ? "✅ attivo" : "⚠️ " + (s.status || "non raggiungibile")}</div></div>)}
        </div>
        <h2>Ecosistema (dati veri)</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {Object.entries(data.counts).map(([k, v]) => <div key={k} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><div>{labels[k] || k}</div><strong style={{ fontSize: 28 }}>{v === null ? "da collegare" : v}</strong></div>)}
        </div>
        <p style={{ opacity: .7, fontSize: 12 }}>Aggiornato: {new Date(data.generatedAt).toLocaleString("it-IT")} · Solo conteggi, mai contenuti messaggi.</p>
      </>}
    </main>
  );
}
