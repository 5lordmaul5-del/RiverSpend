import { createClient } from "@supabase/supabase-js";

function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { ok: false, error: "Metodo non consentito." });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const authorization = req.headers.authorization || "";
  const userToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!supabaseUrl || !supabaseKey) return json(res, 503, { ok: false, status: "auth-not-configured" });
  if (!userToken) return json(res, 401, { ok: false, status: "login-required" });

  const authClient = createClient(supabaseUrl, supabaseKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await authClient.auth.getUser(userToken);
  if (error || !data?.user) return json(res, 401, { ok: false, status: "invalid-session" });

  const sharedCore = process.env.RIVER_AI_BACKEND === "standalone";
  const runtimeUrl = sharedCore ? process.env.RIVER_AI_STANDALONE_URL : process.env.RIVER_SSAI_SIGNALS_URL;
  const runtimeToken = sharedCore ? process.env.RIVER_AI_ADMIN_TOKEN : process.env.RIVER_SSAI_SIGNALS_TOKEN;
  if (!runtimeUrl || !runtimeToken || runtimeToken.length < 32) return json(res, 503, { ok: false, status: "runtime-not-configured" });

  let endpoint;
  try {
    endpoint = new URL("/ready", runtimeUrl);
    if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password) throw new Error("Invalid URL");
  } catch {
    return json(res, 503, { ok: false, status: "invalid-runtime-url" });
  }

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      headers: { authorization: "Bearer " + runtimeToken },
      signal: AbortSignal.timeout(8000),
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok !== true) {
      return json(res, 503, { ok: false, status: payload.status || "model-unavailable", provider: payload.provider || "unknown", model: payload.model || "unknown" });
    }
    return json(res, 200, { ok: true, status: "ready", mode: sharedCore ? "shared-core" : "signals-local", provider: payload.provider || "configured-provider", model: payload.model || "local" });
  } catch {
    return json(res, 503, { ok: false, status: "runtime-unreachable" });
  }
}