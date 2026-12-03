import { createClient } from "@supabase/supabase-js";
import {
  isValidSignalsConversation,
  normalizeSignalsMessages
} from "../../../lib/riverSSAI/signalsGateway.mjs";

const recentRequests = new Map();

function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Metodo non consentito." });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const riverSsaiUrl = process.env.RIVER_SSAI_SIGNALS_URL;
  const riverSsaiToken = process.env.RIVER_SSAI_SIGNALS_TOKEN;

  if (!supabaseUrl || !serviceKey || !riverSsaiUrl || !riverSsaiToken || riverSsaiToken.length < 32) {
    return json(res, 503, {
      error: "Nova RiverSSAI locale non è ancora collegata. Nessun provider esterno verrà usato."
    });
  }

  const authorization = req.headers.authorization || "";
  const userToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!userToken) return json(res, 401, { error: "Accedi a RiverSignals per usare Nova." });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await admin.auth.getUser(userToken);
  if (error || !data?.user) return json(res, 401, { error: "Sessione non valida. Accedi di nuovo a RiverSignals." });

  const now = Date.now();
  const last = recentRequests.get(data.user.id) || 0;
  if (now - last < 2500) {
    res.setHeader("Retry-After", "3");
    return json(res, 429, { error: "Attendi qualche secondo prima di inviare un'altra richiesta." });
  }
  recentRequests.set(data.user.id, now);
  if (recentRequests.size > 10_000) {
    for (const [userId, stamp] of recentRequests) {
      if (now - stamp > 60_000) recentRequests.delete(userId);
      if (recentRequests.size <= 10_000) break;
    }
    while (recentRequests.size > 10_000) recentRequests.delete(recentRequests.keys().next().value);
  }

  const messages = normalizeSignalsMessages(req.body?.messages);
  if (!isValidSignalsConversation(messages)) {
    return json(res, 400, { error: "Scrivi una richiesta prima di inviare." });
  }

  let endpoint;
  try {
    endpoint = new URL("/v1/signals/chat", riverSsaiUrl);
    if (!["http:", "https:"].includes(endpoint.protocol)) throw new Error("Protocollo non supportato");
  } catch {
    return json(res, 503, { error: "Indirizzo del runtime RiverSSAI non valido." });
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + riverSsaiToken
      },
      body: JSON.stringify({ messages }),
      signal: AbortSignal.timeout(95_000),
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("RiverSSAI Signals runtime returned status", response.status);
      return json(res, response.status === 429 ? 429 : 503, {
        error: payload?.error || "Nova RiverSSAI locale non è momentaneamente disponibile."
      });
    }
    if (typeof payload.answer !== "string" || !payload.answer.trim()) {
      return json(res, 502, { error: "Nova non ha restituito una risposta valida." });
    }
    return json(res, 200, {
      answer: payload.answer.trim(),
      mode: "riverssai-nova-local",
      provider: payload.provider || "ollama-local",
      model: payload.model || "local",
      agent: "nova"
    });
  } catch (runtimeError) {
    console.error("RiverSSAI Signals gateway failed:", runtimeError?.name || "unknown");
    return json(res, runtimeError?.name === "TimeoutError" ? 504 : 503, {
      error: runtimeError?.name === "TimeoutError"
        ? "Nova sta impiegando troppo tempo. Riprova tra poco."
        : "Il runtime locale RiverSSAI non è raggiungibile. Nessun provider esterno verrà usato."
    });
  }
}
