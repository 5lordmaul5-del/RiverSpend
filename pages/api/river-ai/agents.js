import { createClient } from "@supabase/supabase-js";
import { authorizeToolRequest } from "../../../lib/riverSSAI/authBoundary.mjs";

function json(res, status, body) { return res.status(status).json(body); }

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { error: "Metodo non consentito." });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const standaloneUrl = String(process.env.RIVER_AI_STANDALONE_URL || "").trim();
  const standaloneToken = String(process.env.RIVER_AI_ADMIN_TOKEN || "");
  if (!supabaseUrl || !serviceKey || !standaloneUrl || standaloneToken.length < 32) {
    return json(res, 503, { error: "I River Mini personalizzati richiedono il runtime RiverSSAI locale configurato." });
  }
  const accessToken = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const auth = await authorizeToolRequest(admin, accessToken);
  if (auth.status !== 200) return json(res, auth.status, auth.body);

  let endpoint;
  try { endpoint = new URL(standaloneUrl); }
  catch { return json(res, 503, { error: "URL del runtime RiverSSAI non valido." }); }
  const localDevelopment = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(endpoint.hostname);
  if (endpoint.protocol !== "https:" && !localDevelopment) return json(res, 503, { error: "Il runtime RiverSSAI deve essere raggiunto tramite HTTPS." });
  endpoint.pathname = endpoint.pathname.replace(/\/$/, "") + "/v1/agents";
  endpoint.search = "";
  endpoint.hash = "";

  try {
    const upstream = await fetch(endpoint.toString(), {
      method: req.method,
      headers: {
        Authorization: "Bearer " + standaloneToken,
        "Content-Type": "application/json"
      },
      body: req.method === "POST" ? JSON.stringify(req.body || {}) : undefined,
      signal: AbortSignal.timeout(15000)
    });
    const payload = await upstream.json().catch(() => ({}));
    return json(res, upstream.status, payload);
  } catch {
    return json(res, 503, { error: "RiverSSAI locale non raggiungibile. Verifica che il runtime sia avviato." });
  }
}
