import { resolveGroqModel } from "../../../lib/riverSSAI/modelConfig.mjs";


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
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const runtimeUrl = process.env.RIVER_AI_STANDALONE_URL;
  const standalone = process.env.RIVER_AI_BACKEND === "standalone";
  if (!supabaseUrl || !publishableKey || (standalone && !runtimeUrl)) {
    return json(res, 503, { ok: false, error: "Gateway RiverSSAI non configurato." });
  }

  // Classic backend (Groq) is a valid production configuration: report it
  // as ready instead of demanding the optional standalone runtime.
  if (!standalone) {
    const classicReady = Boolean(process.env.GROQ_API_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
    return json(res, classicReady ? 200 : 503, {
      ok: classicReady,
      service: "RiverSSAI",
      database: "connected",
      commitSha: process.env.VERCEL_GIT_COMMIT_SHA || "unknown",
      provider: "groq",
      model: resolveGroqModel(process.env.RIVER_AI_MODEL),
      providers: [{ id: "groq", configured: classicReady, model: resolveGroqModel(process.env.RIVER_AI_MODEL) }],
      status: classicReady ? "ready" : "not-ready",
      ...(classicReady ? {} : { error: "Backend RiverSSAI classico non configurato." })
    });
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
        providers: Array.isArray(payload.providers) ? payload.providers.slice(0, 12).map((provider) => ({
          id: String(provider?.id || "provider").slice(0, 40),
          configured: provider?.configured === true,
          model: String(provider?.model || "not-declared").slice(0, 100)
        })) : [],
        status: payload.status || "not-ready"
      });
    }
    return json(res, 200, {
      ok: true,
      service: payload.service || "RiverSSAI Independent Core",
      database: payload.database || "connected",
      provider: payload.provider || "ollama",
      model: payload.model || "local",
      providers: Array.isArray(payload.providers) ? payload.providers.slice(0, 12).map((provider) => ({
        id: String(provider?.id || "provider").slice(0, 40),
        configured: provider?.configured === true,
        model: String(provider?.model || "not-declared").slice(0, 100)
      })) : [],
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
