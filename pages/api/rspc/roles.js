import { createClient } from "@supabase/supabase-js";
import { RIVERSPEND_OWNER_USER_ID } from "../../../lib/river-ai-owner";
import { COLLABORATOR_CATEGORIES } from "../../../lib/riverspend-roles";

// RSPC role management. CEO only (owner session + code word).
// CEO role itself is never grantable. Every change lands in rs_role_audit.
const GRANTABLE = ["vice_ceo", "collaborator", "customer"];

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
  return { user: data.user, db: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export default async function handler(req, res) {
  const ctx = await requireCeo(req, res);
  if (!ctx) return;
  const { db, user } = ctx;

  if (req.method === "GET") {
    const [profiles, roles, audit] = await Promise.all([
      db.from("profiles").select("id, display_name, created_at").order("created_at", { ascending: false }).limit(500),
      db.from("rs_user_roles").select("user_id, role, category, granted_by, updated_at"),
      db.from("rs_role_audit").select("target_user_id, actor_user_id, action, role, category, created_at").order("created_at", { ascending: false }).limit(50),
    ]);
    if (profiles.error || roles.error) return res.status(500).json({ error: "Lettura ruoli non riuscita." });
    const byId = Object.fromEntries((roles.data || []).map(r => [r.user_id, r]));
    return res.status(200).json({
      profiles: (profiles.data || []).map(p => ({ id: p.id, name: p.display_name || "Senza nome", role: byId[p.id]?.role || "customer", category: byId[p.id]?.category || null })),
      audit: audit.data || [],
      categories: COLLABORATOR_CATEGORIES,
    });
  }

  if (req.method === "POST") {
    const { userId, role, category } = req.body || {};
    if (!userId || typeof userId !== "string") return res.status(400).json({ error: "Utente mancante." });
    if (userId === RIVERSPEND_OWNER_USER_ID) return res.status(400).json({ error: "Il CEO non si modifica dall'app." });
    if (role === "revoke") {
      const { error } = await db.from("rs_user_roles").delete().eq("user_id", userId);
      if (error) return res.status(500).json({ error: "Revoca non riuscita." });
      await db.from("rs_role_audit").insert({ target_user_id: userId, actor_user_id: user.id, action: "revoke", role: null, category: null });
      return res.status(200).json({ ok: true });
    }
    if (!GRANTABLE.includes(role)) return res.status(400).json({ error: "Ruolo non concedibile." });
    const cat = role === "collaborator" ? String(category || "general") : null;
    if (cat && !COLLABORATOR_CATEGORIES.includes(cat)) return res.status(400).json({ error: "Categoria non valida." });
    const { error } = await db.from("rs_user_roles").upsert(
      { user_id: userId, role, category: cat, granted_by: user.id, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
    if (error) return res.status(500).json({ error: "Nomina non riuscita." });
    await db.from("rs_role_audit").insert({ target_user_id: userId, actor_user_id: user.id, action: "grant", role, category: cat });
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: "Metodo non consentito." });
}
