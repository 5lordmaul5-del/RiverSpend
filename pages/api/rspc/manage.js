import { createClient } from "@supabase/supabase-js";
import { RIVERSPEND_OWNER_USER_ID } from "../../../lib/river-ai-owner";

// RSPC data entry. CEO only (owner session + code word).
async function requireCeo(req, res) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishable || !service) { res.status(503).json({ error: "Configurazione server incompleta." }); return null; }
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) { res.status(401).json({ error: "Accedi con il tuo account CEO." }); return null; }
  const auth = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data?.user) { res.status(401).json({ error: "Sessione non valida." }); return null; }
  const email = String(data.user.email || "").toLowerCase();
  if (data.user.id !== RIVERSPEND_OWNER_USER_ID && !["5lordmaul5@gmail.com", "mauriziolella@yahoo.it"].includes(email)) {
    res.status(403).json({ error: "Account non riconosciuto come CEO." }); return null;
  }
  const expected = String(process.env.RIVER_CEO_CODE || "").trim();
  const given = String(req.headers["x-ceo-code"] || "").trim();
  if (expected && given !== expected) { res.status(403).json({ error: "Parola codice CEO mancante o errata." }); return null; }
  return createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
}

const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const txt = v => String(v || "").trim() || null;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo non consentito." });
  const db = await requireCeo(req, res);
  if (!db) return;
  const b = req.body || {};
  const type = String(b.type || "");
  let table = null, row = null;
  if (type === "expense") { table = "rs_expenses"; row = { category: txt(b.extra) || "generale", amount: num(b.amount), description: txt(b.name) }; }
  else if (type === "supplier") { table = "rs_suppliers"; row = { name: txt(b.name), country: txt(b.extra), contact: txt(b.note), active: true }; }
  else if (type === "employee") { table = "rs_hr_employees"; row = { full_name: txt(b.name), job_title: txt(b.extra), department: txt(b.note), employment_status: "active" }; }
  else if (type === "warehouse") { table = "rs_warehouse_stock"; row = { item_name: txt(b.name), sku: txt(b.extra), quantity: Math.round(num(b.amount)), minimum_quantity: Math.round(num(b.note)) }; }
  else if (type === "eventday") {
    table = "rs_eventday_events";
    row = { title: txt(b.name), event_type: txt(b.extra) || "promo", starts_at: b.start || new Date().toISOString(), ends_at: b.end || b.start || new Date().toISOString(), status: "scheduled", budget_eur: num(b.amount), description: txt(b.note) };
  }
  else if (type === "payroll") { table = "rs_payroll"; row = { period: txt(b.extra), gross: num(b.note), net: num(b.amount), status: "recorded" }; }
  else if (type === "return") { table = "rs_returns"; row = { amount: num(b.amount), reason: txt(b.name), status: txt(b.extra) || "received" }; }
  else if (type === "shipment") { table = "rs_shipments"; row = { carrier: txt(b.name), transport: ["courier", "truck", "plane", "ship", "other"].includes(b.extra) ? b.extra : "courier", status: "preparing", origin_country: txt(b.note), destination_country: txt(b.end), tracking_code: txt(b.start) }; }
  else return res.status(400).json({ error: "Tipo non valido." });
  if ((type === "supplier" || type === "employee" || type === "eventday" || type === "warehouse") && !row.name && !row.full_name && !row.title && !row.item_name) {
    return res.status(400).json({ error: "Nome mancante." });
  }
  const { error } = await db.from(table).insert(row);
  if (error) return res.status(500).json({ error: "Salvataggio non riuscito: " + error.message });
  return res.status(200).json({ ok: true });
}
