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
        <h2>Centro comando CEO</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {[["🛒 Shop","https://www.riverspend.com"],["🤖 River","https://www.riverspend.com/river-ai"],["💬 SpaceSignals","https://signals.riverspend.com/riverspace-signals"],["📱 ScrollChat","https://scrollchat.riverspend.com"]].map(([label,href]) => <a key={label} href={href} style={{ background:"#0e4a66", color:"#fff", borderRadius:12, padding:"12px 16px", fontWeight:800, textDecoration:"none" }}>{label}</a>)}
          <button onClick={() => load()} style={{ border:0, background:"#f5d77a", borderRadius:12, padding:"12px 16px", fontWeight:800, cursor:"pointer" }}>🔄 Aggiorna dati</button>
        </div>
        <h2>Grafici ecosistema</h2>
        <div style={{ display:"grid", gap:10 }}>
          {Object.entries(data.counts).filter(([,v]) => typeof v === "number").map(([k,v]) => { const max = Math.max(1, ...Object.values(data.counts).filter(x => typeof x === "number")); return <div key={k}><div style={{ display:"flex", justifyContent:"space-between" }}><span>{labels[k] || k}</span><strong>{v}</strong></div><div style={{ height:14, background:"#0b3448", borderRadius:99 }}><div style={{ height:14, width: Math.max(3, Math.round(v/max*100)) + "%", background:"#38bdf8", borderRadius:99 }} /></div></div>; })}
        </div>
        <h2>Report e controllo</h2>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))", gap:12 }}>
          {[["💶 Incassi pagati", data.metrics?.revenue == null ? "da collegare" : "€ " + Number(data.metrics.revenue).toFixed(2)],["🧾 Ordini pagati", data.metrics?.paidOrders ?? "da collegare"],["🛒 Ordini Shop", data.metrics?.shopOrders ?? "da collegare"],["👥 Nuovi profili 7 giorni", data.metrics?.profiles7d ?? "da collegare"],["👥 Nuovi profili 30 giorni", data.metrics?.profiles30d ?? "da collegare"],["📈 Ordini 7 giorni", data.metrics?.orders7d ?? "da collegare"],["📈 Ordini 30 giorni", data.metrics?.orders30d ?? "da collegare"],["Spese","da collegare"],["Resi","da collegare"],["Prodotti in viaggio","da collegare"],["Corrieri, tir e aerei","da collegare"],["Abbandoni utenti","da collegare"],["Nazioni e consegne","da collegare"],["Fornitori","da collegare"],["Dipendenti e buste paga","da collegare"]].map(([x,v]) => <div key={x} style={{ background:"#0b3448", borderRadius:14, padding:14 }}><strong>{x}</strong><div style={{ fontSize:22, fontWeight:800 }}>{v}</div></div>)}
        </div>
        <p style={{ opacity: .7, fontSize: 12 }}>Aggiornato: {new Date(data.generatedAt).toLocaleString("it-IT")} · Solo conteggi, mai contenuti messaggi.</p>
      </>}
    </main>
  );
}
