import { createClient } from "@supabase/supabase-js";

// Registra solo nazione/regione aggregate (header geo Vercel), solo con
// consenso analytics dichiarato dal client. Mai IP, mai posizione precisa.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo non consentito." });
  const body = req.body || {};
  if (body.consent !== true) return res.status(403).json({ error: "Consenso analytics mancante." });
  const country = String(req.headers["x-vercel-ip-country"] || "").trim().toUpperCase();
  const region = String(req.headers["x-vercel-ip-country-region"] || "").trim().slice(0, 60);
  if (!/^[A-Z]{2}$/.test(country)) return res.status(200).json({ ok: true, recorded: false });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return res.status(503).json({ error: "Configurazione server incompleta." });
  const sessionId = String(body.session_id || "").slice(0, 80);
  const pagePath = String(body.page_path || "/").split("?")[0].split("#")[0].slice(0, 200) || "/";
  const deviceType = ["mobile", "tablet", "desktop"].includes(body.device_type) ? body.device_type : "unknown";
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.from("rs_site_analytics_events").insert({
    session_id: sessionId || null,
    event_type: "geo_view",
    page_path: pagePath,
    duration_seconds: 0,
    device_type: deviceType,
    metadata: { country, region: region || null, tracking_version: 2, source: "vercel_geo" },
  });
  if (error) return res.status(500).json({ error: "Registrazione non riuscita." });
  return res.status(200).json({ ok: true, recorded: true, country });
}
