import { createClient } from "@supabase/supabase-js";
import { RIVERSPEND_OWNER_USER_ID } from "../../../lib/river-ai-owner";

// RSPC - RiverSpend Panel Control. CEO only: owner session + code word.
// Returns real aggregate counts only, never message contents or secrets.
export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Metodo non consentito." });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishable || !service) return res.status(503).json({ error: "Configurazione server incompleta." });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Accedi con il tuo account CEO." });
  const auth = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data?.user) return res.status(401).json({ error: "Sessione non valida." });
  if (data.user.id !== RIVERSPEND_OWNER_USER_ID && !["5lordmaul5@gmail.com","mauriziolella@yahoo.it"].includes(String(data.user.email||"").toLowerCase())) return res.status(403).json({ error: "Account collegato non riconosciuto come CEO: " + (data.user.email || data.user.id) + ". Accedi con l'account proprietario RiverSpend." });
  const expected = String(process.env.RIVER_CEO_CODE || "").trim();
  const given = String(req.headers["x-ceo-code"] || "").trim();
  if (expected && given !== expected) return res.status(403).json({ error: "Parola codice CEO mancante o errata." });
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const count = async (table, filter) => {
    try {
      let q = db.from(table).select("*", { count: "exact", head: true });
      if (filter) q = filter(q);
      const { count: c, error: e } = await q;
      return e ? null : c;
    } catch { return null; }
  };
  const [products, profiles, orders, scrollPosts, conversations, messages, statuses, roles] = await Promise.all([
    count("products", q => q.in("status", ["published", "sold"])),
    count("profiles"),
    count("payment_orders"),
    count("rs_scrollchat_posts"),
    count("rs_chat_conversations"),
    count("rs_chat_messages"),
    count("rs_chat_statuses"),
    count("rs_user_roles"),
  ]);
  const services = [];
  for (const [name, target] of [["RiverSpend", "https://www.riverspend.com/"], ["RiverSSAI", "https://www.riverspend.com/river-ai"], ["SpaceSignals", "https://signals.riverspend.com/riverspace-signals"], ["ScrollChat", "https://scrollchat.riverspend.com/"]]) {
    try { const r = await fetch(target, { signal: AbortSignal.timeout(8000) }); services.push({ name, status: r.status }); }
    catch { services.push({ name, status: null }); }
  }
  const sum = async (table, column, filter) => { try { let q = db.from(table).select(column).limit(10000); if (filter) q = filter(q); const { data: rows, error: e } = await q; return e ? null : (rows || []).reduce((a, r) => a + (Number(r[column]) || 0), 0); } catch { return null; } };
  const since = days => new Date(Date.now() - days * 86400000).toISOString();
  const [revenue, paidOrders, shopOrders, profiles7d, profiles30d, orders7d, orders30d, expenses, returnsCount, shipments, suppliers, employees, payroll] = await Promise.all([
    sum("payment_orders", "amount", q => q.eq("status", "paid").not("metadata", "cs", JSON.stringify({ test_mode: true }))),
    count("payment_orders", q => q.eq("status", "paid").not("metadata", "cs", JSON.stringify({ test_mode: true }))),
    count("orders"),
    count("profiles", q => q.gte("created_at", since(7))),
    count("profiles", q => q.gte("created_at", since(30))),
    count("payment_orders", q => q.gte("created_at", since(7))),
    count("payment_orders", q => q.gte("created_at", since(30))),
    sum("rs_expenses", "amount"), count("rs_returns"), count("rs_shipments"), count("rs_suppliers"), count("rs_employees"), sum("rs_payroll", "net"),
  ]);
  return res.status(200).json({ ceo: "Maurizio Lella", generatedAt: new Date().toISOString(), counts: { products, profiles, orders, scrollPosts, conversations, messages, statuses, roles }, metrics: { revenue, paidOrders, shopOrders, profiles7d, profiles30d, orders7d, orders30d, expenses, returnsCount, shipments, suppliers, employees, payroll }, services });
}
