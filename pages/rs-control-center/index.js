import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export default function RSPC() {
  const [state, setState] = useState("Verifica accesso CEO…");
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [rolesData, setRolesData] = useState(null);
  const [selUser, setSelUser] = useState("");
  const [selRole, setSelRole] = useState("collaborator");
  const [selCat, setSelCat] = useState("general");
  const [roleMsg, setRoleMsg] = useState("");
  const [form, setForm] = useState({ type: "expense", name: "", amount: "", extra: "", note: "", start: "", end: "" });
  const [formMsg, setFormMsg] = useState("");
  async function submitForm() {
    const r = await fetch("/api/rspc/manage", { method: "POST", headers: await authHeaders(), body: JSON.stringify(form) });
    const body = await r.json().catch(() => ({}));
    setFormMsg(r.ok ? "✅ Salvato. Aggiorno i dati…" : (body.error || "Non riuscito."));
    if (r.ok) { setForm({ ...form, name: "", amount: "", extra: "", note: "", start: "", end: "" }); load(); }
  }
  async function authHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    return { Authorization: "Bearer " + (session?.access_token || ""), "x-ceo-code": sessionStorage.getItem("riverssai-ceo-code") || "", "Content-Type": "application/json" };
  }
  async function loadRoles() {
    const r = await fetch("/api/rspc/roles", { headers: await authHeaders() });
    const body = await r.json().catch(() => ({}));
    if (r.ok) setRolesData(body);
  }
  async function assignRole(role) {
    if (!selUser) { setRoleMsg("Scegli prima un utente."); return; }
    const r = await fetch("/api/rspc/roles", { method: "POST", headers: await authHeaders(), body: JSON.stringify({ userId: selUser, role, category: selCat }) });
    const body = await r.json().catch(() => ({}));
    setRoleMsg(r.ok ? "Fatto: ruolo aggiornato e registrato." : (body.error || "Non riuscito."));
    if (r.ok) { loadRoles(); load(); }
  }
  async function load(code) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) { setState("Ospite su questo dominio: accedi prima su RiverSpend con il tuo account CEO, poi torna qui e ricarica."); return; }
    const r = await fetch("/api/rspc/overview", { headers: { Authorization: "Bearer " + session.access_token, "x-ceo-code": code || sessionStorage.getItem("riverssai-ceo-code") || "" } });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) { setState(body.error || "Accesso negato."); return; }
    setData(body); setState(body.viewerRole === "ceo" ? "CEO verificato: " + body.ceo : body.viewerRole === "vice_ceo" ? "Vice CEO: vedi tutto tranne contatti utenti e nomine" : "Collaboratore " + (body.viewerCategory || "") + ": vedi solo la tua sezione"); if (body.viewerRole === "ceo") loadRoles();
  }
  useEffect(() => { load(); }, []);
  const labels = { products: "🛒 Prodotti Shop", profiles: "👥 Profili", orders: "🧾 Ordini", scrollPosts: "📱 Post ScrollChat", conversations: "💬 Conversazioni SpaceSignals", messages: "✉️ Messaggi (solo conteggio)", statuses: "⭕ Stati", roles: "👑 Ruoli assegnati" };
  const money = v => v == null ? "da collegare" : "€ " + Number(v).toFixed(2);
  const num = v => v == null ? "da collegare" : v;
  const m = data?.metrics || {};
  const missing = "Fonte non ancora attiva: la tabella va creata in Supabase con la migration già pronta. Finché non è applicata, qui resta “da collegare”, nessun numero inventato.";
  const reports = [
    ["💶 Incassi pagati", money(m.revenue), "Solo pagamenti veri con stato “paid”: i pagamenti di prova (test_mode) sono esclusi. Fonte: payment_orders."],
    ["🧾 Ordini pagati", num(m.paidOrders), "Ordini pagati veri, prove escluse. Fonte: payment_orders."],
    ["🛒 Ordini Shop", num(m.shopOrders), "Tutti gli ordini Shop registrati. Fonte: orders."],
    ["👥 Nuovi profili 7 giorni", num(m.profiles7d), "Profili creati negli ultimi 7 giorni. Fonte: profiles."],
    ["👥 Nuovi profili 30 giorni", num(m.profiles30d), "Profili creati negli ultimi 30 giorni. Fonte: profiles."],
    ["📈 Ordini 7 giorni", num(m.orders7d), "Ordini di pagamento creati negli ultimi 7 giorni. Fonte: payment_orders."],
    ["📈 Ordini 30 giorni", num(m.orders30d), "Ordini di pagamento creati negli ultimi 30 giorni. Fonte: payment_orders."],
    ["💸 Spese", money(m.expenses), m.expenses == null ? missing : "Totale spese registrate. Fonte: rs_expenses."],
    ["↩️ Resi", num(m.returnsCount), m.returnsCount == null ? missing : "Resi registrati. Fonte: rs_returns."],
    ["🚚 Prodotti in viaggio", num(m.shipments), m.shipments == null ? missing : "Spedizioni registrate con corriere, mezzo (tir/aereo/nave) e nazioni. Fonte: rs_shipments."],
    ["🏭 Fornitori", num(m.suppliers), m.suppliers == null ? missing : "Fornitori registrati. Fonte: rs_suppliers."],
    ["🧑‍💼 Dipendenti", num(m.employees), m.employees == null ? missing : "Dipendenti registrati. Fonte: rs_employees."],
    ["🧾 Buste paga (netto)", money(m.payroll), m.payroll == null ? missing : "Totale netto buste paga registrate. Fonte: rs_payroll."],
    ["🚛 Corrieri, tir e aerei", m.shipments == null ? "da collegare" : "nelle spedizioni", m.shipments == null ? missing : "Mezzo di trasporto registrato su ogni spedizione: corriere, tir, aereo o nave."],
    ["🌍 Nazioni e consegne", m.shipments == null ? "da collegare" : "nelle spedizioni", m.shipments == null ? missing : "Nazione di partenza e di consegna registrate su ogni spedizione."],
    ["🚪 Abbandoni utenti", "da collegare", "Serve il registro eventi (rs_analytics_events) attivo nelle app: finché non raccoglie dati veri, nessun numero inventato."],
  ];
  const card = { background: "#0b3448", borderRadius: 14, padding: 14, color: "#e8f7ff", border: 0, textAlign: "left", cursor: "pointer", font: "inherit" };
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
          {[["🛒 Shop", "https://www.riverspend.com"], ["🤖 River", "https://www.riverspend.com/river-ai"], ["💬 SpaceSignals", "https://signals.riverspend.com/riverspace-signals"], ["📱 ScrollChat", "https://scrollchat.riverspend.com"]].map(([label, href]) => <a key={label} href={href} style={{ background: "#0e4a66", color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, textDecoration: "none" }}>{label}</a>)}
          <button onClick={() => load()} style={{ border: 0, background: "#f5d77a", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>🔄 Aggiorna dati</button>
        </div>
        <h2>Grafici ecosistema</h2>
        <div style={{ display: "grid", gap: 10 }}>
          {Object.entries(data.counts).filter(([, v]) => typeof v === "number").map(([k, v]) => { const max = Math.max(1, ...Object.values(data.counts).filter(x => typeof x === "number")); return <div key={k}><div style={{ display: "flex", justifyContent: "space-between" }}><span>{labels[k] || k}</span><strong>{v}</strong></div><div style={{ height: 14, background: "#0b3448", borderRadius: 99 }}><div style={{ height: 14, width: Math.max(3, Math.round(v / max * 100)) + "%", background: "#38bdf8", borderRadius: 99 }} /></div></div>; })}
        </div>
        <h2>Report e controllo (tocca una scheda)</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {reports.map(([title, value, info]) => <button key={title} onClick={() => setDetail(detail?.title === title ? null : { title, value, info })} style={card}><strong>{title}</strong><div style={{ fontSize: 22, fontWeight: 800 }}>{value}</div></button>)}
        </div>
        {detail && <div style={{ background: "#0e4a66", borderRadius: 14, padding: 16, marginTop: 12 }}>
          <strong>{detail.title}: {detail.value}</strong>
          <p style={{ margin: "8px 0 0" }}>{detail.info}</p>
        </div>}
        <h2>📜 Registro totale RiverSpend</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 12 }}>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}>
            <strong>Pagine più viste (7 giorni, con consenso)</strong>
            {(data.topPagesList || []).map(p => <div key={p.path} style={{ display: "flex", justifyContent: "space-between" }}><span>{p.path}</span><b>{p.views}</b></div>)}
            {!(data.topPagesList || []).length && <div>Da collegare</div>}
          </div>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 14, maxHeight: 320, overflowY: "auto" }}>
            <strong>Ultimi eventi registrati</strong>
            {(data.recentEvents || []).map((e, i) => <div key={i} style={{ fontSize: 13, opacity: .9 }}>{new Date(e.created_at).toLocaleString("it-IT")} · {e.event_type} · {e.page_path} · {e.device_type || ""}</div>)}
            {!(data.recentEvents || []).length && <div>Da collegare</div>}
          </div>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 14, maxHeight: 320, overflowY: "auto" }}>
            <strong>Azioni su ruoli e collaboratori</strong>
            {(data.roleAudit || []).map((a, i) => <div key={i} style={{ fontSize: 13, opacity: .9 }}>{new Date(a.created_at).toLocaleString("it-IT")} · {a.action || "azione"} · {a.target_role || a.role || ""}</div>)}
            {!(data.roleAudit || []).length && <div>Nessuna azione registrata finora</div>}
          </div>
        </div>
        <p style={{ opacity: .8, fontSize: 13 }}>Registro lecito: eventi con consenso, azioni collaboratori, vendite e statistiche. Mai contenuti chat private, chiavi E2EE o password.</p>
        <h2>🕵️ Concorrenti sotto osservazione (fonti pubbliche)</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {["Meta", "SpaceX", "Anthropic", "Google", "Amazon", "OpenAI", "TikTok", "Telegram", "Apple", "Microsoft"].map(name => (
            <div key={name} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}>
              <strong>{name}</strong>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <a href={"https://news.google.com/search?q=" + encodeURIComponent(name) + "&hl=it"} target="_blank" rel="noreferrer" style={{ color: "#7dd3fc" }}>Notizie</a>
                <a href={"https://www.google.com/search?q=" + encodeURIComponent(name + " nuovi prodotti prezzi lanci")} target="_blank" rel="noreferrer" style={{ color: "#7dd3fc" }}>Prodotti e prezzi</a>
              </div>
            </div>
          ))}
        </div>
        <p style={{ opacity: .8, fontSize: 13 }}>Solo informazioni pubbliche e legali: notizie, lanci, prezzi, brevetti e annunci ufficiali. Niente accessi non autorizzati.</p>
        <h2>⬇️ Report scaricabili</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {[["daily", "📅 Giornaliero"], ["weekly", "🗓️ Settimanale"], ["monthly", "📆 Mensile"], ["yearly", "🏆 Annuale"]].map(([key, label]) => (
            <button key={key} onClick={() => {
              const p = data.periods?.[key] || {};
              const lines = ["Report RSPC " + label, "Generato;" + new Date().toLocaleString("it-IT"), "Periodo giorni;" + (p.days ?? ""), "Incassi veri EUR;" + (p.revenue ?? "da collegare"), "Ordini;" + (p.orders ?? "da collegare"), "Nuovi profili;" + (p.newProfiles ?? "da collegare"), "Messaggi SpaceSignals (conteggio);" + (p.messages ?? "da collegare"), "Spese EUR;" + (p.expenses ?? "da collegare"), "Utenti registrati;" + (data.users || []).length, "Utenti attivi 7 giorni;" + (data.users || []).filter(u => u.active7d).length, "Consegne effettuate;" + (data.delivery?.delivered ?? 0), "Ordini totali;" + (data.delivery?.total ?? 0)];
              const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
              const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "rspc-report-" + key + ".csv"; a.click(); URL.revokeObjectURL(a.href);
            }} style={{ border: 0, background: "#0e4a66", color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>{label}</button>
          ))}
        </div>
        <h2>📊 Statistiche e utenti</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {[["👥 Utenti registrati", (data.users || []).length], ["🟢 Attivi 7 giorni", (data.users || []).filter(u => u.active7d).length], ["🟢 Attivi 30 giorni", (data.users || []).filter(u => u.active30d).length], ["🌐 Sessioni sito 24h", data.apps?.sessions24h ?? "da collegare"], ["💬 SpaceSignals messaggi 7g", data.apps?.spacesignals?.messages7d ?? "da collegare"], ["📱 ScrollChat post", data.apps?.scrollchat?.posts ?? "da collegare"], ["❤️ ScrollChat like", data.apps?.scrollchat?.likes ?? "da collegare"], ["🌊 RiverSpendSocialNetwork post", data.apps?.socialNetwork?.posts ?? "da collegare"], ["🤖 River esecuzioni", data.apps?.river?.runs ?? "da collegare"]].map(([t, v]) => <div key={t} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><div>{t}</div><strong style={{ fontSize: 26 }}>{v}</strong></div>)}
        </div>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, marginTop: 12, maxHeight: 420, overflowY: "auto" }}>
          <strong>Utenti (nome, età se registrata, contatti, ruolo, ultimo accesso)</strong>
          {(data.users || []).map(u => <div key={u.id} style={{ padding: "8px 0", borderBottom: "1px solid #ffffff22", fontSize: 14 }}>
            <strong>{u.name}</strong> · {u.role}{u.category ? " (" + u.category + ")" : ""}{u.age != null ? " · " + u.age + " anni" : " · età non registrata"}<br />
            <span style={{ opacity: .85 }}>{u.email || "email non registrata"}{u.phone ? " · " + u.phone : ""} · ultimo accesso: {u.lastSignInAt ? new Date(u.lastSignInAt).toLocaleString("it-IT") : "mai"}</span>
          </div>)}
        </div>
        <h2>🧑‍🤝‍🧑 Clienti che comprano di più</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16 }}>
          {(data.customers || []).length === 0 && <span>Nessun ordine registrato.</span>}
          {(data.customers || []).map(c => <div key={c.id} style={{ padding: "6px 0" }}><strong>{c.name}</strong> · {c.orders} ordini</div>)}
        </div>
        <h2>🚚 Consegne</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {[["📦 Ordini totali", data.delivery?.total ?? 0], ["✅ Consegne effettuate", data.delivery?.delivered ?? 0], ["⏳ In attesa conferma", data.delivery?.pending ?? 0], ["🚛 Spedizioni registrate", m.shipments ?? "da collegare"]].map(([t, v]) => <div key={t} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><div>{t}</div><strong style={{ fontSize: 26 }}>{v}</strong></div>)}
        </div>
        <h2>🎉 Calendario EventDay e promozioni</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 8 }}>
          {(data.eventdays || []).length === 0 && <span>Nessun EventDay in calendario: quando ne crei uno, qui vedi quando parte, quando finisce e il budget.</span>}
          {(data.eventdays || []).map(e => <div key={e.id}><strong>{e.title}</strong> · {e.status} · parte {new Date(e.starts_at).toLocaleString("it-IT")} · finisce {new Date(e.ends_at).toLocaleString("it-IT")} · budget {money(e.budget_eur)}</div>)}
          <strong>Promozioni / campagne pubblicitarie</strong>
          {(data.campaigns || []).length === 0 && <span>Nessuna promozione in corso.</span>}
          {(data.campaigns || []).map(c => <div key={c.id}><strong>{c.title}</strong> · {c.advertiser_name || ""} · {c.status} · budget {money(c.budget_eur)}</div>)}
        </div>
        <h2>💶 Finanze: incassi, perdite, buste paga</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {[["💶 Incassi veri", money(data.finance?.revenue)], ["💸 Spese / perdite", money(data.finance?.expenses)], ["↩️ Resi (importo)", money(data.finance?.returnsAmount)], ["🧾 Buste paga netto", money(data.finance?.payrollNet)], ["🏦 Saldo (incassi - spese - resi - buste)", money(data.finance?.balance)]].map(([t, v]) => <div key={t} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><div>{t}</div><strong style={{ fontSize: 24 }}>{v}</strong></div>)}
        </div>
        <h2>🧑‍💼 Dipendenti e 🏭 fornitori</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 16 }}>
            <strong>Dipendenti ({(data.hrRows || []).length})</strong>
            {(data.hrRows || []).length === 0 && <div style={{ opacity: .85 }}>Nessun dipendente registrato.</div>}
            {(data.hrRows || []).map(e => <div key={e.id} style={{ padding: "6px 0" }}><strong>{e.full_name}</strong> · {e.job_title || ""} · {e.department || ""} · {e.employment_status || ""}</div>)}
          </div>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 16 }}>
            <strong>Fornitori ({(data.supplierRows || []).length})</strong>
            {(data.supplierRows || []).length === 0 && <div style={{ opacity: .85 }}>Nessun fornitore registrato.</div>}
            {(data.supplierRows || []).map(s => <div key={s.id} style={{ padding: "6px 0" }}><strong>{s.name}</strong> · {s.country || ""} · {s.contact || ""} · {s.active ? "attivo" : "non attivo"}</div>)}
          </div>
        </div>
        <h2>🏬 Scorte di magazzino</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 8 }}>
          <div>Quantità totale registrata sui prodotti Shop: <strong>{data.apps?.stockTotal ?? "da collegare"}</strong> · righe magazzino: <strong>{(data.warehouseRows || []).length}</strong></div>
          {(data.warehouseRows || []).map(w => <div key={w.id}><strong>{w.item_name || w.sku}</strong> · quantità {w.quantity} · riservati {w.reserved_quantity} · minimo {w.minimum_quantity}</div>)}
          <strong>⚠️ Prodotti quasi finiti (scorta ≤ 2)</strong>
          {(data.lowStock || []).length === 0 && <span>Nessun prodotto quasi finito.</span>}
          {(data.lowStock || []).map(p => <div key={p.id}><strong>{p.name}</strong> · scorta {p.stock} · {money(p.price)}</div>)}
        </div>
        <h2>➕ Inserisci dati (solo CEO)</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 10 }}>
          <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
            <option value="expense">💸 Spesa / perdita</option>
            <option value="supplier">🏭 Fornitore</option>
            <option value="employee">🧑‍💼 Dipendente</option>
            <option value="warehouse">🏬 Scorta magazzino</option>
            <option value="eventday">🎉 EventDay / promozione</option>
            <option value="payroll">🧾 Busta paga</option>
            <option value="return">↩️ Reso</option>
            <option value="shipment">🚚 Spedizione</option>
          </select>
          <input placeholder="Nome / titolo / descrizione" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <input placeholder="Importo € / quantità" inputMode="decimal" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <input placeholder="Categoria / paese / ruolo / periodo / mezzo (courier, truck, plane, ship)" value={form.extra} onChange={e => setForm({ ...form, extra: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <input placeholder="Note / contatto / reparto / lordo busta paga / nazione partenza" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <label style={{ fontSize: 14 }}>Inizio EventDay / codice tracking spedizione
            <input type="datetime-local" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} style={{ display: "block", width: "100%", padding: 12, borderRadius: 10, fontSize: 16, marginTop: 6 }} />
          </label>
          <label style={{ fontSize: 14 }}>Fine EventDay
            <input type="datetime-local" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} style={{ display: "block", width: "100%", padding: 12, borderRadius: 10, fontSize: 16, marginTop: 6 }} />
          </label>
          <button onClick={submitForm} style={{ border: 0, background: "#f5d77a", borderRadius: 12, padding: "14px 16px", fontWeight: 800, cursor: "pointer", fontSize: 16 }}>Salva in RSPC</button>
          {formMsg && <p style={{ margin: 0 }}>{formMsg}</p>}
        </div>
        <h2>👑 Nomine e collaboratori</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 10 }}>
          <p style={{ margin: 0, opacity: .85 }}>Gerarchia: CEO unico Maurizio → Vice CEO → Collaboratore per categoria → Cliente → Ospite. Ogni nomina e revoca finisce nel registro di controllo.</p>
          <select value={selUser} onChange={e => setSelUser(e.target.value)} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
            <option value="">Scegli utente…</option>
            {(rolesData?.profiles || []).map(p => <option key={p.id} value={p.id}>{p.name} · {p.role}{p.category ? " (" + p.category + ")" : ""}</option>)}
          </select>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <select value={selRole} onChange={e => setSelRole(e.target.value)} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
              <option value="vice_ceo">Vice CEO</option>
              <option value="collaborator">Collaboratore</option>
              <option value="customer">Cliente</option>
            </select>
            <select value={selCat} onChange={e => setSelCat(e.target.value)} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
              <option value="shop">Shop</option>
              <option value="spacesignals">SpaceSignals</option>
              <option value="scrollchat">ScrollChat</option>
              <option value="support">Supporto</option>
              <option value="marketing">Marketing</option>
              <option value="general">Generale</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button onClick={() => assignRole(selRole)} style={{ border: 0, background: "#f5d77a", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>Nomina</button>
            <button onClick={() => assignRole("revoke")} style={{ border: 0, background: "#7f1d1d", color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>Revoca ruolo</button>
          </div>
          {roleMsg && <p style={{ margin: 0 }}>{roleMsg}</p>}
          <strong>Registro di controllo (ultime azioni)</strong>
          {(rolesData?.audit || []).length === 0 && <span style={{ opacity: .8 }}>Nessuna nomina ancora.</span>}
          {(rolesData?.audit || []).map((a, i) => <div key={i} style={{ opacity: .9, fontSize: 14 }}>{new Date(a.created_at).toLocaleString("it-IT")} · {a.action === "grant" ? "Nomina" : "Revoca"} {a.role || ""}{a.category ? " (" + a.category + ")" : ""}</div>)}
        </div>
        <p style={{ opacity: .7, fontSize: 12 }}>Aggiornato: {new Date(data.generatedAt).toLocaleString("it-IT")} · Solo conteggi, mai contenuti messaggi.</p>
      </>}
    </main>
  );
}
