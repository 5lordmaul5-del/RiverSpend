import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { AGENTS_REGISTRY, AGENT_SQUADS, getAgentPrompt } from "../lib/riverSSAI/agentsRegistry.mjs";
import { selectTeam } from "../lib/riverSSAI/router.mjs";

const { Pool } = pg;
const PORT = Number(process.env.PORT || 8787);
const DATABASE_URL = process.env.DATABASE_URL || "";
const ADMIN_TOKEN = process.env.RIVER_AI_ADMIN_TOKEN || "";
const MODEL_URL = process.env.RIVER_AI_LOCAL_URL || "http://127.0.0.1:11434/v1/chat/completions";
const MODEL = process.env.RIVER_AI_LOCAL_MODEL || "qwen2.5:7b";
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const GROQ_URL = process.env.RIVER_AI_GROQ_URL || "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = process.env.RIVER_AI_GROQ_MODEL || "openai/gpt-oss-20b";
const PROVIDER_TIMEOUT_MS = Math.max(10000, Math.min(120000, Number(process.env.RIVER_AI_PROVIDER_TIMEOUT_MS || 90000)));
const MAX_BODY = 24 * 1024;
const MAX_MESSAGE = 4000;
const MAX_HISTORY = 12;
const MAX_RESPONSE_TOKENS = Math.max(800, Math.min(3000, Number(process.env.RIVER_AI_MAX_RESPONSE_TOKENS || 1800)));
const MAX_TEAM_SPECIALISTS = 30;
const MAX_PARALLEL = Math.max(1, Math.min(2, Number(process.env.RIVER_AI_MAX_PARALLEL || 1)));
const RATE_LIMIT = Math.max(1, Number(process.env.RIVER_AI_MAX_REQUESTS_PER_MINUTE || 20));
const ALLOWED_TEAM_SIZES = [2, 4, 8, 10, 20, 30];
const hits = new Map();

const databaseConfig = DATABASE_URL
  ? { connectionString: DATABASE_URL }
  : {
      host: process.env.PGHOST || "127.0.0.1",
      port: Number(process.env.PGPORT || 5432),
      database: process.env.PGDATABASE || "riverssai",
      user: process.env.PGUSER || "riverai",
      password: process.env.PGPASSWORD || ""
    };
if ((!DATABASE_URL && !databaseConfig.password) || ADMIN_TOKEN.length < 32) {
  throw new Error("DATABASE_URL or PG* database credentials and a RIVER_AI_ADMIN_TOKEN of at least 32 characters are required.");
}
const pool = new Pool({
  ...databaseConfig,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: true } : undefined
});

const schemaPath = path.resolve("infra/river-ai/schema.sql");
await pool.query(fs.readFileSync(schemaPath, "utf8"));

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
function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function authorized(req) {
  const value = req.headers.authorization || "";
  return value.startsWith("Bearer ") && safeEqual(value.slice(7), ADMIN_TOKEN);
}
function rateLimited(req) {
  const ip = req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_LIMIT;
}
async function readBody(req) {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (Buffer.byteLength(data) > MAX_BODY) throw new Error("BODY_TOO_LARGE");
  }
  return data ? JSON.parse(data) : {};
}
async function callLocalModel(messages, maxTokens = 900) {
  const response = await fetch(MODEL_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature: 0.25,
      max_tokens: maxTokens,
      chat_template_kwargs: { enable_thinking: false }
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("LOCAL_MODEL_ERROR");
    error.status = response.status;
    throw error;
  }
  const answer = result?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) throw new Error("EMPTY_MODEL_RESPONSE");
  return answer.trim();
}
async function callGroqModel(messages, maxTokens = 900) {
  const response = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + GROQ_API_KEY
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages,
      temperature: 0.25,
      max_tokens: maxTokens
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("GROQ_MODEL_ERROR");
    error.status = response.status;
    throw error;
  }
  const answer = result?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) throw new Error("EMPTY_GROQ_RESPONSE");
  return answer.trim();
}

// Cloud inference is preferred when a server-side Groq key exists. The local
// Ollama-compatible model remains a private fallback, not a mandatory dependency.
async function callConfiguredModel(messages, maxTokens = 900) {
  if (GROQ_API_KEY) {
    const cloudMessages = messages.map((message, index) => index === 0 && message.role === "system"
      ? { ...message, content: message.content + "\nIDENTITÀ RUNTIME: provider Groq, modello " + GROQ_MODEL + ". Se ti chiedono quale modello usi, indica questo nome esatto." }
      : message);
    try {
      return { answer: await callGroqModel(cloudMessages, maxTokens), provider: "groq", model: GROQ_MODEL, fallback: false };
    } catch (cloudError) {
      const localMessages = messages.map((message, index) => index === 0 && message.role === "system"
        ? { ...message, content: message.content + "\nIDENTITÀ RUNTIME: provider locale Ollama-compatible, modello " + MODEL + ". Se ti chiedono quale modello usi, indica questo nome esatto." }
        : message);
      try {
        return { answer: await callLocalModel(localMessages, maxTokens), provider: "ollama", model: MODEL, fallback: true };
      } catch (localError) {
        localError.cloudProviderStatus = cloudError.status || null;
        throw localError;
      }
    }
  }
  const localMessages = messages.map((message, index) => index === 0 && message.role === "system"
    ? { ...message, content: message.content + "\nIDENTITÀ RUNTIME: provider locale Ollama-compatible, modello " + MODEL + ". Se ti chiedono quale modello usi, indica questo nome esatto." }
    : message);
  return { answer: await callLocalModel(localMessages, maxTokens), provider: "ollama", model: MODEL, fallback: false };
}

async function runWithLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function runner() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
  return results;
}

const SYSTEM = `Sei RiverSSAI 10.0. Nova è la coordinatrice centrale dell’ecosistema RiverSpend e coordina 89 ruoli specialistici registrati in 10 squadre (90 ruoli contando Nova). Gli specialisti sono ruoli e istruzioni eseguiti dal modello AI, non 90 intelligenze coscienti o processi sempre attivi.

OBIETTIVO DELLA RISPOSTA: comprendere davvero la richiesta e fornire una risposta utile, completa e proporzionata. Rispondi prima alla domanda principale; poi spiega i passaggi necessari. Non fermarti a frasi generiche o promesse. Se la richiesta contiene più punti, affrontali tutti.

METODO: usa la conoscenza canonica e la memoria come contesto, ma distingui sempre informazioni di progetto, dati verificati in tempo reale, ipotesi e proposte. Per affermazioni sullo stato corrente di repository, servizi, build, deployment, quote o account, richiedi una fonte o uno strumento aggiornato: la documentazione storica non prova lo stato live. Se mancano elementi essenziali, dichiara cosa manca e fai una sola domanda mirata. Se non sai, dillo chiaramente e indica come verificare.

QUALITÀ: evita risposte vaghe, ripetizioni, contraddizioni e dettagli inventati. Spiega termini tecnici in modo comprensibile. Per attività complesse usa, quando utile, questa struttura: obiettivo, analisi, decisione, passi operativi, rischi e verifiche. Per domande semplici rispondi direttamente senza imporre una struttura lunga. Mantieni i vincoli e le decisioni già confermate dall’utente.

SICUREZZA E TRASPARENZA: non dichiarare di aver eseguito operazioni che non hai eseguito. Non eseguire pagamenti, trasferimenti, pubblicazioni, merge, deploy o cancellazioni senza autorizzazione esplicita. Non rivelare segreti, credenziali o dati privati. Non promettere sicurezza assoluta. Le azioni commerciali richiedono approvazione umana esplicita.`;

// Canonical RiverSpend project knowledge is loaded by Nova at runtime.
// It is attached once to the selected agent or final coordinator, not to every specialist call.
const MASTER_KNOWLEDGE_PATH = path.resolve("docs/RIVERSPEND_MASTER_KNOWLEDGE.md");
const MASTER_KNOWLEDGE = fs.existsSync(MASTER_KNOWLEDGE_PATH)
  ? fs.readFileSync(MASTER_KNOWLEDGE_PATH, "utf8").slice(0, 18000)
  : "";
const MASTER_KNOWLEDGE_CONTEXT = MASTER_KNOWLEDGE
  ? "\n\nCONOSCENZA CANONICA RIVERSPEND (fonte versionata; verifica sempre lo stato live):\n" + MASTER_KNOWLEDGE
  : "";

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  // Health endpoints are exposed through a temporary tunnel during remote testing;
  // require the same server-only bearer token as every other runtime endpoint.
  if (["/health", "/ready"].includes(url.pathname) && !authorized(req)) {
    return send(res, 401, { error: "Accesso amministratore non valido." });
  }
  if (req.method === "GET" && url.pathname === "/health") {
    try {
      await pool.query("SELECT 1");
      return send(res, 200, {
        ok: true,
        service: "RiverSSAI Independent Core",
        database: "connected",
        status: "alive",
        registeredRoles: Object.keys(AGENTS_REGISTRY).length,
        squads: Object.keys(AGENT_SQUADS).length
      });
    } catch {
      return send(res, 503, { ok: false, service: "RiverSSAI Independent Core", database: "unavailable", status: "not-ready" });
    }
  }

  // Readiness is separate from liveness: the API may be alive while Ollama
  // is starting or the configured model has not yet been downloaded.
  if (req.method === "GET" && url.pathname === "/ready") {
    let database = "connected";
    let modelStatus = "available";
    try {
      await pool.query("SELECT 1");
    } catch {
      database = "unavailable";
    }
    try {
      // If cloud is not configured, check Ollama tags or llama.cpp's OpenAI-compatible server at /health.
      if (GROQ_API_KEY) {
        const modelsUrl = new URL(GROQ_URL);
        modelsUrl.pathname = modelsUrl.pathname.replace(/\/chat\/completions$/, "/models");
        const response = await fetch(modelsUrl, {
          headers: { authorization: "Bearer " + GROQ_API_KEY },
          signal: AbortSignal.timeout(5000)
        });
        const payload = await response.json().catch(() => ({}));
        modelStatus = response.ok && Array.isArray(payload.data) && payload.data.some((item) => item.id === GROQ_MODEL)
          ? "available"
          : response.ok ? "not-installed" : "unreachable";
      } else {
        const providerOrigin = new URL(MODEL_URL).origin;
        const tagsResponse = await fetch(providerOrigin + "/api/tags", {
          signal: AbortSignal.timeout(3000)
        }).catch(() => null);
        if (tagsResponse?.ok) {
          const payload = await tagsResponse.json().catch(() => ({}));
          const models = Array.isArray(payload.models) ? payload.models : [];
          const wanted = String(MODEL).toLowerCase();
          modelStatus = models.some((item) => {
            const name = String(item?.name || item?.model || "").toLowerCase();
            return name === wanted || name.startsWith(wanted + ":") || wanted.startsWith(name + ":");
          }) ? "available" : "not-installed";
        } else {
          const healthResponse = await fetch(providerOrigin + "/health", {
            signal: AbortSignal.timeout(3000)
          }).catch(() => null);
          modelStatus = healthResponse?.ok ? "available" : "unreachable";
        }
      }
    } catch {
      modelStatus = "unreachable";
    }
    const ready = database === "connected" && modelStatus === "available";
    return send(res, ready ? 200 : 503, {
      ok: ready,
      service: "RiverSSAI Independent Core",
      database,
      provider: GROQ_API_KEY ? "groq" : "ollama",
      model: GROQ_API_KEY ? GROQ_MODEL : MODEL,
      fallbackProvider: GROQ_API_KEY ? "ollama" : null,
      fallbackModel: GROQ_API_KEY ? MODEL : null,
      modelStatus,
      status: ready ? "ready" : "not-ready"
    });
  }

  if (!["POST", "GET"].includes(req.method) || !["/v1/chat", "/v1/memories", "/v1/agents"].includes(url.pathname)) {
    return send(res, 404, { error: "Not found" });
  }
  if (!authorized(req)) return send(res, 401, { error: "Accesso amministratore non valido." });
  if (rateLimited(req)) return send(res, 429, { error: "Limite temporaneo raggiunto. Riprova tra un minuto." });

  if (req.method === "GET" && url.pathname === "/v1/agents") {
    return send(res, 200, {
      totalRoles: Object.keys(AGENTS_REGISTRY).length,
      squads: AGENT_SQUADS,
      maxSpecialistsPerRequest: MAX_TEAM_SPECIALISTS,
      allowedTeamSizes: ALLOWED_TEAM_SIZES
    });
  }
  if (req.method !== "POST") return send(res, 405, { error: "Metodo non consentito." });

  try {
    const body = await readBody(req);
    if (url.pathname === "/v1/memories") {
      const title = String(body.title || "").slice(0, 160).trim();
      const content = String(body.content || "").slice(0, 4000).trim();
      const category = String(body.category || "note").slice(0, 40);
      const ownerId = body.ownerId === undefined ? "owner" : String(body.ownerId);
      if (!title || !content) return send(res, 400, { error: "Titolo e contenuto sono obbligatori." });
      if (ownerId !== "owner" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) {
        return send(res, 400, { error: "Identificativo account non valido." });
      }
      const result = await pool.query(
        "INSERT INTO river_ai_memories(owner_id,title,content,category) VALUES($1,$2,$3,$4) RETURNING id,created_at",
        [ownerId, title, content, category]
      );
      await pool.query(
        "INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)",
        ["memory.write", "success", { id: result.rows[0].id }]
      );
      return send(res, 201, { memory: result.rows[0] });
    }

    const messages = Array.isArray(body.messages) ? body.messages.slice(-MAX_HISTORY) : [];
    const safe = messages
      .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE) }));
    if (!safe.length || safe[safe.length - 1].role !== "user") {
      return send(res, 400, { error: "Inserisci un messaggio." });
    }

    const latestPrompt = safe[safe.length - 1].content;
    const requestedAgent = String(body.agent || "nova");
    const isTeam = requestedAgent === "team";
    if (!isTeam && !Object.prototype.hasOwnProperty.call(AGENTS_REGISTRY, requestedAgent)) {
      return send(res, 400, { error: "Specialista non riconosciuto." });
    }
    if (isTeam && !ALLOWED_TEAM_SIZES.includes(Number(body.teamSize || 4))) {
      return send(res, 400, { error: "Dimensione squadra non valida. Valori ammessi: 2, 4, 8, 10, 20 o 30." });
    }

    // SpaceSignals passes the verified Supabase user id; legacy owner calls remain isolated.
    const ownerId = body.ownerId === undefined ? "owner" : String(body.ownerId);
    if (ownerId !== "owner" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) {
      return send(res, 400, { error: "Identificativo account non valido." });
    }

    const memoryResult = await pool.query(
      "SELECT title,content,category FROM river_ai_memories WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 8",
      [ownerId]
    );
    const memoryText = memoryResult.rows
      .map((m) => "[" + m.category + "] " + m.title + ": " + m.content.slice(0, 300))
      .join("\n")
      .slice(0, 1800);
    const memoryContext = memoryText ? "\nMemoria privata:\n" + memoryText : "";

    let answer;
    let agentsUsed;
    let providerUsed = "ollama";
    let modelUsed = MODEL;
    let providerFallback = false;
    if (isTeam) {
      const team = selectTeam(Number(body.teamSize || 4), latestPrompt)
        .filter((key) => key !== "general_assistant")
        .slice(0, MAX_TEAM_SPECIALISTS);
      if (!team.length) {
        const result = await callConfiguredModel([
          { role: "system", content: SYSTEM + MASTER_KNOWLEDGE_CONTEXT + memoryContext + "\nRUOLO: " + getAgentPrompt("nova") },
          ...safe
        ], MAX_RESPONSE_TOKENS);
        answer = result.answer;
        providerUsed = result.provider;
        modelUsed = result.model;
        providerFallback = result.fallback;
        agentsUsed = ["nova"];
      } else {
        // Il modello locale su Android è una singola istanza: non lanciare una richiesta
        // per specialista (né una sintesi aggiuntiva). Un'unica inferenza coordina i ruoli.
        const activeTeam = team.slice(0, 4);
        const specialistBrief = activeTeam
          .map((key) => "- " + key + ": " + getAgentPrompt(key))
          .join("\n");
        const result = await callConfiguredModel([
          {
            role: "system",
            content: SYSTEM + MASTER_KNOWLEDGE_CONTEXT + memoryContext +
              "\nSei NOVA, coordinatrice. Coordina in questa singola elaborazione i seguenti ruoli specialistici:" +
              "\n" + specialistBrief +
              "\nPer ogni ruolo applica il suo punto di vista alla stessa richiesta. Poi integra i risultati in una sola risposta, indicando evidenze, rischi, verifiche e prossimi passi. Non fingere che i ruoli siano modelli separati."
          },
          ...safe
        ], MAX_RESPONSE_TOKENS);
        answer = result.answer;
        providerUsed = result.provider;
        modelUsed = result.model;
        providerFallback = result.fallback;
        agentsUsed = ["nova", ...activeTeam];
      }
    } else {
      const result = await callConfiguredModel([
        { role: "system", content: SYSTEM + MASTER_KNOWLEDGE_CONTEXT + memoryContext + "\nRUOLO ATTIVO: " + getAgentPrompt(requestedAgent) },
        ...safe
      ], MAX_RESPONSE_TOKENS);
      answer = result.answer;
      providerUsed = result.provider;
      modelUsed = result.model;
      providerFallback = result.fallback;
      agentsUsed = [requestedAgent];
    }

    const last = safe[safe.length - 1].content;
    await pool.query(
      "INSERT INTO river_ai_memories(owner_id,title,content,category,source) VALUES($1,$2,$3,$4,$5),($1,$6,$7,$8,$9)",
      [ownerId, "Messaggio utente", last, "conversation", "river-ai-chat", "Risposta Nova", answer.slice(0, 4000), "conversation", "river-ai-chat"]
    );
    await pool.query(
      "INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)",
      ["chat", "success", { provider: providerUsed, model: modelUsed, fallback: providerFallback, agentsUsed }]
    );
    return send(res, 200, {
      answer,
      provider: providerUsed,
      model: modelUsed,
      providerFallback,
      agent: isTeam ? "team" : requestedAgent,
      agentsUsed,
      teamSize: isTeam ? Math.max(0, agentsUsed.length - 1) : 1,
      memory: "saved",
      maxParallel: MAX_PARALLEL
    });
  } catch (error) {
    if (error.message === "BODY_TOO_LARGE") return send(res, 413, { error: "Richiesta troppo grande." });
    if (error instanceof SyntaxError) return send(res, 400, { error: "JSON non valido." });
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return send(res, 504, { error: "Il modello locale ha superato il tempo massimo." });
    }
    if (error?.message === "LOCAL_MODEL_ERROR" || error?.message === "EMPTY_MODEL_RESPONSE") {
      await pool.query(
        "INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)",
        ["chat", "local_model_error", { status: error.status || null }]
      ).catch(() => {});
      return send(res, 502, { error: "Il modello AI locale non è disponibile o ha restituito una risposta vuota. Verifica Ollama e il modello installato." });
    }
    console.error("RiverSSAI standalone error:", error.message);
    return send(res, 500, { error: "Errore interno RiverSSAI." });
  }
});

server.listen(PORT, "0.0.0.0", () => console.log("RiverSSAI Independent Core listening on " + PORT));
