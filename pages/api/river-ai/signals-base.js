import { createClient } from "@supabase/supabase-js";
import { isValidSignalsConversation, normalizeSignalsMessages } from "../../../lib/riverSSAI/signalsGateway.mjs";

const recentRequests = new Map();

function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

function safeEndpoint(baseUrl, path) {
  try {
    const endpoint = new URL(path, baseUrl);
    if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password) return null;
    return endpoint;
  } catch {
    return null;
  }
}

function allowRequest(userId) {
  const now = Date.now();
  const last = recentRequests.get(userId) || 0;
  if (now - last < 2500) return false;
  recentRequests.set(userId, now);
  if (recentRequests.size > 10000) {
    for (const [id, stamp] of recentRequests) {
      if (now - stamp > 60000) recentRequests.delete(id);
      if (recentRequests.size <= 10000) break;
    }
  }
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Metodo non consentito." });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return json(res, 503, { error: "Verifica della sessione SpaceSignals non configurata." });

  const authorization = req.headers.authorization || "";
  const userToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!userToken) return json(res, 401, { error: "Accedi a SpaceSignals per usare Nova." });

  const authClient = createClient(supabaseUrl, supabaseKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await authClient.auth.getUser(userToken);
  if (error || !data?.user) return json(res, 401, { error: "Sessione non valida. Accedi di nuovo a SpaceSignals." });
  if (!allowRequest(data.user.id)) {
    res.setHeader("Retry-After", "3");
    return json(res, 429, { error: "Attendi qualche secondo prima di inviare un'altra richiesta." });
  }

  const messages = normalizeSignalsMessages(req.body?.messages);
  if (!isValidSignalsConversation(messages)) return json(res, 400, { error: "Scrivi una richiesta prima di inviare." });

  const sharedCore = process.env.RIVER_AI_BACKEND === "standalone";
  const runtimeUrl = sharedCore ? process.env.RIVER_AI_STANDALONE_URL : process.env.RIVER_SSAI_SIGNALS_URL;
  const runtimeToken = sharedCore ? process.env.RIVER_AI_ADMIN_TOKEN : process.env.RIVER_SSAI_SIGNALS_TOKEN;
  if (!runtimeUrl || !runtimeToken || runtimeToken.length < 32) {
    return json(res, 503, { error: "Nova RiverSSAI non è ancora collegata al runtime. Configurazione server mancante; nessun provider esterno verrà usato." });
  }

  const endpoint = safeEndpoint(runtimeUrl, sharedCore ? "/v1/chat" : "/v1/signals/chat");
  if (!endpoint) return json(res, 503, { error: "Indirizzo del runtime RiverSSAI non valido." });

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + runtimeToken },
      body: JSON.stringify(sharedCore ? { messages, agent: "nova", teamSize: 1, ownerId: data.user.id } : { messages }),
      signal: AbortSignal.timeout(95000),
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 429) res.setHeader("Retry-After", response.headers.get("retry-after") || "60");
      const status = [400, 429, 502, 503, 504].includes(response.status) ? response.status : 503;
      return json(res, status, { error: payload?.error || "Nova RiverSSAI non è momentaneamente disponibile." });
    }
    if (typeof payload.answer !== "string" || !payload.answer.trim()) return json(res, 502, { error: "Nova non ha restituito una risposta valida." });
    return json(res, 200, {
      answer: payload.answer.trim(),
      mode: sharedCore ? "riverssai-shared-core" : "riverssai-nova-local",
      provider: payload.provider || (sharedCore ? "configured-provider" : "ollama-local"),
      model: payload.model || "local",
      agent: payload.agent || "nova",
      backend: sharedCore ? "riverssai-independent-core" : "signals-local-runtime"
    });
  } catch (runtimeError) {
    const status = runtimeError?.name === "TimeoutError" ? 504 : 503;
    console.error("RiverSSAI Signals gateway failed:", runtimeError?.name || "unknown");
    return json(res, status, { error: status === 504 ? "Nova sta impiegando troppo tempo. Riprova tra poco." : "Il runtime RiverSSAI non è raggiungibile. Nessun provider esterno verrà usato." });
  }
}