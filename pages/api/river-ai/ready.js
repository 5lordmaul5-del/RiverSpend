import { createClient } from "@supabase/supabase-js";

function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Metodo non consentito." });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const runtimeUrl = process.env.RIVER_AI_STANDALONE_URL;
  if (!supabaseUrl || !serviceKey || !runtimeUrl) {
    return json(res, 503, { ok: false, error: "Gateway RiverSSAI non configurato." });
  }

  const authorization = req.headers.authorization || "";
  const userToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!userToken) return json(res, 401, { ok: false, error: "Accesso richiesto." });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await admin.auth.getUser(userToken);
  if (error || !data?.user) return json(res, 401, { ok: false, error: "Sessione non valida." });

  const { data: ownerAccess, error: ownerError } = await admin
    .from("river_ai_owner_access")
    .select("tier")
    .eq("singleton", true)
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (ownerError || ownerAccess?.tier !== "nova_ultra_power_mega") {
    return json(res, 403, { ok: false, error: "Accesso non autorizzato." });
  }

  let endpoint;
  try {
    endpoint = new URL("/ready", runtimeUrl);
    if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
      throw new Error("Invalid runtime URL");
    }
  } catch {
    return json(res, 503, { ok: false, error: "Indirizzo del runtime RiverSSAI non valido." });
  }

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok !== true) {
      return json(res, 503, {
        ok: false,
        service: payload.service || "RiverSSAI Independent Core",
        database: payload.database || "unknown",
        provider: payload.provider || "unknown",
        model: payload.model || "unknown",
        status: payload.status || "not-ready"
      });
    }
    return json(res, 200, {
      ok: true,
      service: payload.service || "RiverSSAI Independent Core",
      database: payload.database || "connected",
      provider: payload.provider || "ollama",
      model: payload.model || "local",
      status: "ready"
    });
  } catch {
    return json(res, 503, {
      ok: false,
      service: "RiverSSAI Independent Core",
      status: "runtime-unreachable",
      error: "Il server RiverSSAI non è raggiungibile dall'app web."
    });
  }
}
