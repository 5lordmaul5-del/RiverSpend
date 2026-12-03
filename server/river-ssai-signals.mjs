import http from "node:http";
import crypto from "node:crypto";
import {
  buildSignalsModelMessages,
  isValidSignalsConversation,
  normalizeSignalsMessages
} from "../lib/riverSSAI/signalsGateway.mjs";

const HOST = process.env.RIVER_SSAI_SIGNALS_HOST || "127.0.0.1";
const PORT = Number(process.env.RIVER_SSAI_SIGNALS_PORT || 8788);
const TOKEN = process.env.RIVER_SSAI_SIGNALS_TOKEN || "";
const MODEL_URL = process.env.RIVER_SSAI_LOCAL_URL || "http://127.0.0.1:11434/v1/chat/completions";
const MODEL = process.env.RIVER_SSAI_LOCAL_MODEL || "qwen2.5:7b";
const MAX_BODY_BYTES = 24 * 1024;
const MAX_REQUESTS_PER_MINUTE = 20;
const recentRequests = new Map();

if (TOKEN.length < 32) {
  throw new Error("RIVER_SSAI_SIGNALS_TOKEN must contain at least 32 characters.");
}

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(payload);
}

function authorized(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(TOKEN);
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

function rateLimited(req) {
  const key = req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (recentRequests.get(key) || []).filter((stamp) => now - stamp < 60_000);
  recent.push(now);
  recentRequests.set(key, recent);
  if (recentRequests.size > 2000) {
    for (const [ip, stamps] of recentRequests) {
      const active = stamps.filter((stamp) => now - stamp < 60_000);
      if (active.length) recentRequests.set(ip, active);
      else recentRequests.delete(ip);
      if (recentRequests.size <= 2000) break;
    }
  }
  return recent.length > MAX_REQUESTS_PER_MINUTE;
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) throw new Error("BODY_TOO_LARGE");
  }
  const value = raw ? JSON.parse(raw) : {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new SyntaxError("JSON_OBJECT_REQUIRED");
  }
  return value;
}

async function modelReady() {
  try {
    const origin = new URL(MODEL_URL).origin;
    const response = await fetch(origin + "/api/tags", { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return false;
    const payload = await response.json();
    return Array.isArray(payload.models) && payload.models.some((item) => item?.name === MODEL);
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, service: "RiverSSAI Signals Nova", status: "alive" });
  }
  if (req.method === "GET" && url.pathname === "/ready") {
    const ready = await modelReady();
    return send(res, ready ? 200 : 503, {
      ok: ready,
      service: "RiverSSAI Signals Nova",
      provider: "ollama-local",
      model: MODEL,
      status: ready ? "ready" : "model-unavailable"
    });
  }
  if (req.method !== "POST" || url.pathname !== "/v1/signals/chat") {
    return send(res, 404, { error: "Not found." });
  }
  if (rateLimited(req)) {
    res.setHeader("retry-after", "60");
    return send(res, 429, { error: "Limite temporaneo raggiunto. Riprova tra un minuto." });
  }
  if (!authorized(req)) return send(res, 401, { error: "Accesso RiverSSAI non autorizzato." });

  try {
    const body = await readJson(req);
    const messages = normalizeSignalsMessages(body.messages);
    if (!isValidSignalsConversation(messages)) {
      return send(res, 400, { error: "Inserisci un messaggio valido." });
    }

    const response = await fetch(MODEL_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: buildSignalsModelMessages(messages),
        temperature: 0.3,
        max_tokens: 800
      }),
      signal: AbortSignal.timeout(90_000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("RiverSSAI local inference failed with status", response.status);
      return send(res, 503, { error: "Il modello locale RiverSSAI non è disponibile." });
    }
    const answer = result?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return send(res, 502, { error: "Nova non ha restituito una risposta valida." });
    }
    return send(res, 200, {
      answer: answer.trim(),
      provider: "ollama-local",
      model: MODEL,
      agent: "nova",
      memory: "isolated-session-only"
    });
  } catch (error) {
    if (error.message === "BODY_TOO_LARGE") return send(res, 413, { error: "Richiesta troppo grande." });
    if (error instanceof SyntaxError) return send(res, 400, { error: "JSON non valido." });
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return send(res, 504, { error: "Il modello locale ha superato il tempo massimo." });
    }
    console.error("RiverSSAI Signals request failed:", error?.message || "unknown");
    return send(res, 500, { error: "Errore interno RiverSSAI." });
  }
});

server.listen(PORT, HOST, () => {
  console.log("RiverSSAI Signals Nova listening on " + HOST + ":" + PORT);
});
