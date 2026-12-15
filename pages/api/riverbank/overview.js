import { createClient } from "@supabase/supabase-js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Metodo non consentito." });
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sessione RiverSpend richiesta." });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return res.status(503).json({ error: "Configurazione RiverBank server incompleta." });
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await db.auth.getUser(token);
  if (authError || !authData?.user) return res.status(401).json({ error: "Sessione RiverSpend non valida." });
  const { data, error } = await db.rpc("rs_riverbank_overview");
  if (error) return res.status(503).json({ error: "Registro RiverBank non ancora disponibile. Applica la migrazione RiverFinance." });
  return res.status(200).json(data || { accounts: [], journal_count: 0, entry_count: 0 });
}
