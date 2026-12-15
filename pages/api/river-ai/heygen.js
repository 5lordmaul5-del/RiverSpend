import { createClient } from "@supabase/supabase-js";

const API = "https://api.heygen.com";
const MAX_PROMPT = 4000;
const jsonError = (res, status, error) => res.status(status).json({ error });

async function requireUser(req, res) {
  const authorization = req.headers.authorization || "";
  if (!authorization.startsWith("Bearer ")) {
    jsonError(res, 401, "Accedi a RiverSpend per usare RiverAI Video.");
    return null;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    jsonError(res, 503, "Autenticazione non configurata sul server.");
    return null;
  }
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getUser(authorization.slice(7));
  if (error || !data?.user) {
    jsonError(res, 401, "Sessione RiverSpend non valida. Accedi di nuovo.");
    return null;
  }
  return data.user;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const user = await requireUser(req, res);
  if (!user) return;

  const apiKey = process.env.HEYGEN_API_KEY;
  if (!apiKey) return jsonError(res, 503, "RiverAI Video non è ancora configurato: manca la chiave HeyGen sul server.");

  if (req.method === "POST") {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const app = typeof req.body?.app === "string" ? req.body.app : "RiverSpend";
    const allowedApps = ["SpaceSignals", "ScrollChat", "RiverSpendShop", "RiverSpendSocialNetwork"];
    if (!prompt || prompt.length > MAX_PROMPT) return jsonError(res, 400, "Descrivi il video (massimo 4.000 caratteri).");
    if (!allowedApps.includes(app)) return jsonError(res, 400, "Applicazione non riconosciuta.");
    const idempotencyKey = req.headers["idempotency-key"];
    if (typeof idempotencyKey !== "string" || !/^[A-Za-z0-9_:.-]{1,255}$/.test(idempotencyKey)) {
      return jsonError(res, 400, "Chiave richiesta non valida. Riprova.");
    }
    try {
      const response = await fetch(API + "/v3/video-agents", {
        method: "POST",
        headers: {
          "X-Api-Key": apiKey,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify({
          prompt: "Destinazione: " + app + ". Lingua: italiano. Crea un contenuto video coerente con il brand RiverSpend. " + prompt,
          orientation: app === "RiverSpendShop" ? "landscape" : "portrait"
        }),
        signal: AbortSignal.timeout(30000)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = response.status === 401 || response.status === 403
          ? "HeyGen ha rifiutato la chiave o i permessi API."
          : response.status === 402
            ? "Crediti API HeyGen insufficienti. Nessun altro tentativo è stato avviato."
            : response.status === 429
              ? "Limite HeyGen raggiunto. Riprova più tardi."
              : "HeyGen non ha accettato la richiesta (HTTP " + response.status + ").";
        return jsonError(res, response.status >= 500 ? 502 : response.status, message);
      }
      return res.status(202).json({
        ok: true,
        app,
        job: payload.data || payload,
        message: "Richiesta inviata a HeyGen. La generazione è asincrona e può consumare crediti API."
      });
    } catch (error) {
      return jsonError(res, 502, error?.name === "TimeoutError" ? "HeyGen non ha risposto in tempo. Verifica i lavori prima di riprovare." : "Connessione a HeyGen non riuscita.");
    }
  }

  if (req.method === "GET") {
    const videoId = typeof req.query?.videoId === "string" ? req.query.videoId : "";
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(videoId)) return jsonError(res, 400, "ID video non valido.");
    try {
      const response = await fetch(API + "/v3/videos/" + encodeURIComponent(videoId), {
        headers: { "X-Api-Key": apiKey },
        signal: AbortSignal.timeout(15000)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return jsonError(res, response.status >= 500 ? 502 : response.status, "Impossibile leggere lo stato del video da HeyGen.");
      return res.status(200).json({ ok: true, video: payload.data || payload });
    } catch {
      return jsonError(res, 502, "Connessione a HeyGen non riuscita.");
    }
  }

  res.setHeader("Allow", "GET, POST");
  return jsonError(res, 405, "Metodo non consentito.");
}
