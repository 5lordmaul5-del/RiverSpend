import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { AGENTS_REGISTRY, AGENT_SQUADS, getAgentPrompt } from "../lib/riverSSAI/agentsRegistry.mjs";
import { selectTeam } from "../lib/riverSSAI/router.mjs";
import { enqueueSupremeTask } from "../lib/riverSSAI/supreme-submit.mjs";

const { Pool } = pg;
const DATABASE_URL = process.env.DATABASE_URL;
const ADMIN_TOKEN = process.env.RIVER_AI_ADMIN_TOKEN || "";
const MODEL_URL = process.env.RIVER_AI_LOCAL_URL || "http://127.0.0.1:11434/v1/chat/completions";
const MODEL = process.env.RIVER_AI_LOCAL_MODEL || "qwen2.5:7b";
const MAX_BODY = 24 * 1024;
const MODEL_TIMEOUT_MS = boundedInteger(process.env.RIVER_AI_MODEL_TIMEOUT_MS, 90000, 10000, 180000);
const MAX_MESSAGE = 4000;
const MAX_HISTORY = 12;
const MAX_TEAM_SPECIALISTS = 30;
// Reject malformed environment numbers safely by falling back to conservative defaults.
function boundedInteger(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.trunc(parsed))) : fallback;
}
const PORT = boundedInteger(process.env.PORT, 8787, 1, 65535);
const MAX_PARALLEL = boundedInteger(process.env.RIVER_AI_MAX_PARALLEL, 1, 1, 2);
const RATE_LIMIT = boundedInteger(process.env.RIVER_AI_MAX_REQUESTS_PER_MINUTE, 20, 1, 1000);
const ALLOWED_TEAM_SIZES = [2, 4, 8, 10, 20, 30];
const hits = new Map();
const MAX_ACTIVE_CHAT_REQUESTS = boundedInteger(process.env.RIVER_AI_MAX_ACTIVE_CHAT_REQUESTS, 1, 1, 2);
let activeChatRequests = 0;

if (!DATABASE_URL || ADMIN_TOKEN.length < 32) {
  throw new Error("DATABASE_URL and a RIVER_AI_ADMIN_TOKEN of at least 32 characters are required.");
}
const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: true } : undefined
});

const schemaPath = path.resolve("infra/river-ai/schema.sql");
await pool.query(fs.readFileSync(schemaPath, "utf8"));
// Initialize persistent operational queue/memory schema on startup.
const operationalSchemaPath = path.resolve("infra/river-ai/operational-memory.sql");
await pool.query(fs.readFileSync(operationalSchemaPath, "utf8"));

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
  const limited = recent.length >= RATE_LIMIT;
  // Store at most RATE_LIMIT timestamps plus one; do not grow state on rejected requests.
  if (!limited) recent.push(now);
  hits.set(ip, recent);
  // Bound limiter state by both key count and per-key entries.
  if (hits.size > 5000) {
    for (const [key, timestamps] of hits) {
      if (!timestamps.some((t) => now - t < 60000)) hits.delete(key);
    }
    while (hits.size > 5000) hits.delete(hits.keys().next().value);
  }
  return limited;
}
async function readBody(req) {
  const declaredLength = req.headers["content-length"];
  if (declaredLength !== undefined) {
    const parsedLength = Number(declaredLength);
    if (!Number.isFinite(parsedLength) || parsedLength < 0) throw new Error("INVALID_CONTENT_LENGTH");
    if (parsedLength > MAX_BODY) throw new Error("BODY_TOO_LARGE");
  }
  const contentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") throw new Error("UNSUPPORTED_CONTENT_TYPE");
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > MAX_BODY) throw new Error("BODY_TOO_LARGE");
    chunks.push(buffer);
  }
  const data = Buffer.concat(chunks, totalBytes).toString("utf8");
  return data ? JSON.parse(data) : {};
}
async function callLocalModel(messages, maxTokens = 900) {
  const response = await fetch(MODEL_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, messages, temperature: 0.25, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS)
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

const SYSTEM = `Sei RiverSSAI 10.0: Nova coordina una rete di 90 ruoli registrati, con 89 specialisti organizzati in 10 squadre. Gli specialisti sono ruoli eseguiti dal modello locale, non 90 intelligenze coscienti o processi sempre attivi.
Rispondi in italiano, in modo concreto e verificabile. Distingui fatti, ipotesi e proposte. Non dichiarare di aver eseguito operazioni che non hai eseguito. Non eseguire pagamenti, trasferimenti, pubblicazioni o cancellazioni. Non rivelare segreti. Non promettere sicurezza assoluta. Le azioni commerciali richiedono approvazione umana esplicita.`;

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
      const ollamaOrigin = new URL(MODEL_URL).origin;
      const response = await fetch(ollamaOrigin + "/v1/models", {
        signal: AbortSignal.timeout(3000)
      });
      if (!response.ok) {
        modelStatus = "unreachable";
      } else {
        const payload = await response.json();
        const models = Array.isArray(payload.data) ? payload.data : [];
        modelStatus = models.some((item) => item?.id === MODEL || item?.name === MODEL) ? "available" : "not-installed";
      }
    } catch {
      modelStatus = "unreachable";
    }
    const ready = database === "connected" && modelStatus === "available";
    return send(res, ready ? 200 : 503, {
      ok: ready,
      service: "RiverSSAI Independent Core",
      database,
      provider: "local-openai-compatible",
      model: MODEL,
      modelStatus,
      status: ready ? "ready" : "not-ready"
    });
  }

  if (!["POST", "GET"].includes(req.method) || !["/v1/chat", "/v1/memories", "/v1/agents", "/v1/tasks", "/v1/supreme"].includes(url.pathname) && !/^\/v1\/tasks\/[a-zA-Z0-9-]{1,200}$/.test(url.pathname)) {
    return send(res, 404, { error: "Not found" });
  }
  if (!authorized(req)) return send(res, 401, { error: "Accesso amministratore non valido." });
  if (rateLimited(req)) return send(res, 429, { error: "Limite temporaneo raggiunto. Riprova tra un minuto." });

  if (req.method === "GET" && /^\/v1\/tasks\/[a-zA-Z0-9-]{1,200}$/.test(url.pathname)) {
    const taskId = url.pathname.split("/").pop();
    try {
      const q = await pool.query("SELECT id,agent_id,task_type,status,result,attempts,max_attempts,created_at,updated_at FROM river_ssai_task_queue WHERE id=$1 LIMIT 1", [taskId]);
      if (!q.rows.length) return send(res, 404, { error: "Missione non trovata." });
      return send(res, 200, { task: q.rows[0] });
    } catch (error) {
      console.error("RiverSSAI task status error:", error.message);
      return send(res, 503, { error: "Stato missione temporaneamente non disponibile." });
    }
  }
  if (req.method === "GET" && url.pathname === "/v1/agents") {
    return send(res, 200, {
      totalRoles: Object.keys(AGENTS_REGISTRY).length,
      squads: AGENT_SQUADS,
      maxSpecialistsPerRequest: MAX_TEAM_SPECIALISTS,
      allowedTeamSizes: ALLOWED_TEAM_SIZES
    });
  }
  if (req.method === "GET" && url.pathname === "/v1/memories") {
    const requestedLimit = Number.parseInt(url.searchParams.get("limit") || "10", 10);
    const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(50, requestedLimit)) : 10;
    try {
      const result = await pool.query(
        "SELECT id,title,content,category,created_at FROM river_ai_memories WHERE owner_id='owner' ORDER BY created_at DESC LIMIT $1",
        [limit]
      );
      await pool.query(
        "INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)",
        ["memory.read", "success", { limit, returned: result.rows.length }]
      );
      return send(res, 200, { memories: result.rows, count: result.rows.length });
    } catch (error) {
      console.error("RiverSSAI memory read error:", error.message);
      return send(res, 503, { error: "Memoria temporaneamente non disponibile." });
    }
  }

  if (req.method !== "POST") return send(res, 405, { error: "Metodo non consentito." });
  // Only model chat requests consume the chat semaphore; durable task enqueue,
  // memory writes and other API operations must remain responsive while chat runs.
  const isChatRequest = url.pathname === "/v1/chat";
  if (isChatRequest && activeChatRequests >= MAX_ACTIVE_CHAT_REQUESTS) {
    return send(res, 503, { error: "RiverSSAI è occupata. Riprova tra poco." });
  }
  if (isChatRequest) activeChatRequests += 1;

  try {
    const body = await readBody(req);
    if (url.pathname === "/v1/supreme") {
      if (!body || typeof body !== "object" || Array.isArray(body)) return send(res, 400, { error: "Formato missione non valido." });
      const brief = typeof body.brief === "string" ? body.brief.trim() : "";
      const scope = typeof body.scope === "string" ? body.scope.slice(0,200) : "global";
      const taskType = String(body.taskType || "research");
      const chunks = Array.isArray(body.chunks) ? body.chunks.slice(0,100).map((item) => {
        if (typeof item === "string") return item.slice(0,4000);
        if (item && typeof item === "object" && !Array.isArray(item)) return { title: String(item.title||"").slice(0,300), text: String(item.text||item.content||"").slice(0,4000), source: String(item.source||"").slice(0,500) };
        return "";
      }) : [];
      if (!brief || brief.length > 12000) return send(res, 400, { error: "Brief obbligatorio (massimo 12000 caratteri)." });
      if (!["research","build","review","test","summarize","risk-check"].includes(taskType)) return send(res, 400, { error: "Tipo missione non consentito." });
      try {
        const task = await enqueueSupremeTask(pool, { brief, scope, chunks, taskType });
        await pool.query("INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)", ["supreme.enqueue","success",{taskId:task.taskId,taskType,scope}]);
        return send(res, 202, { task, statusUrl: "/v1/tasks/" + task.taskId, message: "Missione SUPREME accodata; l'esecuzione dipende dal worker locale." });
      } catch (error) {
        console.error("RiverSSAI SUPREME enqueue error:", error.message);
        return send(res, 503, { error: "Coda missioni SUPREME non disponibile." });
      }
    }
    if (url.pathname === "/v1/tasks") {
      if (req.method !== "POST") return send(res, 405, { error: "Metodo non consentito." });
      if (!body || typeof body !== "object" || Array.isArray(body)) return send(res, 400, { error: "Formato missione non valido." });
      const taskType = String(body.taskType || "research");
      const allowed = ["research","build","review","test","summarize","risk-check"];
      const brief = String(body.brief || "").trim();
      const scope = String(body.scope || "global").slice(0,200);
      const agentId = String(body.agentId || "nova").slice(0,100);
      if (!allowed.includes(taskType)) return send(res, 400, { error: "Tipo missione non consentito." });
      if (!brief || brief.length > 4000) return send(res, 400, { error: "Descrizione missione obbligatoria (massimo 4000 caratteri)." });
      const id = crypto.randomUUID();
      try {
        const q = await pool.query("INSERT INTO river_ssai_task_queue(id,agent_id,task_type,payload,max_attempts) VALUES($1,$2,$3,$4,$5) RETURNING id,status,task_type,created_at", [id,agentId,taskType,{brief,scope},3]);
        await pool.query("INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)", ["task.enqueue","success",{id,taskType,scope}]);
        return send(res, 202, { task:q.rows[0], message:"Missione accodata; il worker deve ancora eseguirla." });
      } catch (error) {
        console.error("RiverSSAI task enqueue error:",error.message);
        return send(res,503,{error:"Coda missioni non disponibile."});
      }
    }
    if (url.pathname === "/v1/memories") {
      if (!body || typeof body !== "object" || Array.isArray(body)) return send(res, 400, { error: "Formato memoria non valido." });
      const title = String(body.title || "").slice(0, 160).trim();
      const content = String(body.content || "").slice(0, 4000).trim();
      const rawCategory = String(body.category || "note").trim().toLowerCase();
      const category = /^[a-z0-9_-]{1,40}$/.test(rawCategory) ? rawCategory : "note";
      if (!title || !content) return send(res, 400, { error: "Titolo e contenuto sono obbligatori." });
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await client.query(
          "INSERT INTO river_ai_memories(title,content,category) VALUES($1,$2,$3) RETURNING id,created_at",
          [title, content, category]
        );
        await client.query(
          "INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)",
          ["memory.write", "success", { id: result.rows[0].id }]
        );
        await client.query("COMMIT");
        return send(res, 201, { memory: result.rows[0] });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return send(res, 400, { error: "Formato richiesta non valido." });
    }
    if (body.messages !== undefined && !Array.isArray(body.messages)) {
      return send(res, 400, { error: "La cronologia deve essere un array." });
    }
    const messages = Array.isArray(body.messages) ? body.messages.slice(-MAX_HISTORY) : [];
    const safe = messages
      .filter((m) => m && typeof m === "object" && !Array.isArray(m) && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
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

    const memoryResult = await pool.query(
      "SELECT title,content,category FROM river_ai_memories WHERE owner_id='owner' ORDER BY created_at DESC LIMIT 8"
    );
    const memoryText = memoryResult.rows
      .map((m) => "[" + m.category + "] " + m.title + ": " + m.content.slice(0, 300))
      .join("\n")
      .slice(0, 1800);
    const memoryContext = memoryText ? "\nMemoria privata:\n" + memoryText : "";

    let answer;
    let agentsUsed;
    if (isTeam) {
      const team = selectTeam(Number(body.teamSize || 4), latestPrompt)
        .filter((key) => key !== "general_assistant")
        .slice(0, MAX_TEAM_SPECIALISTS);
      if (!team.length) {
        answer = await callLocalModel([
          { role: "system", content: SYSTEM + memoryContext + "\nRUOLO: " + getAgentPrompt("nova") },
          ...safe
        ], 1100);
        agentsUsed = ["nova"];
      } else {
        const reports = await runWithLimit(team, MAX_PARALLEL, async (specialist) => {
          const report = await callLocalModel([
            { role: "system", content: SYSTEM + "\nRUOLO SPECIALISTA: " + getAgentPrompt(specialist) + "\nFornisci un contributo breve: analisi, un rischio e una verifica." },
            ...(memoryContext ? [{ role: "system", content: memoryContext }] : []),
            { role: "user", content: latestPrompt }
          ], 280);
          return { specialist, report };
        });
        answer = await callLocalModel([
          { role: "system", content: SYSTEM + MASTER_KNOWLEDGE_CONTEXT + memoryContext + "\nSei NOVA, coordinatrice. Integra i contributi, segnala divergenze e restituisci decisione, piano, rischi e verifiche." },
          { role: "user", content: "RICHIESTA:\n" + latestPrompt + "\n\nCONTRIBUTI SPECIALISTI:\n" + reports.map((item) => item.specialist + ":\n" + item.report).join("\n\n") }
        ], 1200);
        agentsUsed = ["nova", ...team];
      }
    } else {
      answer = await callLocalModel([
        { role: "system", content: SYSTEM + MASTER_KNOWLEDGE_CONTEXT + memoryContext + "\nRUOLO ATTIVO: " + getAgentPrompt(requestedAgent) },
        ...safe
      ], 1200);
      agentsUsed = [requestedAgent];
    }

    const last = safe[safe.length - 1].content;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO river_ai_memories(title,content,category,source) VALUES($1,$2,$3,$4),($5,$6,$7,$8)",
        ["Messaggio utente", last, "conversation", "river-ai-chat", "Risposta Nova", answer.slice(0, 4000), "conversation", "river-ai-chat"]
      );
      await client.query(
        "INSERT INTO river_ai_audit(action,status,details) VALUES($1,$2,$3)",
        ["chat", "success", { model: MODEL, agentsUsed }]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    return send(res, 200, {
      answer,
      provider: "local",
      model: MODEL,
      agent: isTeam ? "team" : requestedAgent,
      agentsUsed,
      teamSize: isTeam ? Math.max(0, agentsUsed.length - 1) : 1,
      memory: "saved",
      maxParallel: MAX_PARALLEL
    });
  } catch (error) {
    if (error.message === "BODY_TOO_LARGE") return send(res, 413, { error: "Richiesta troppo grande." });
    if (error.message === "INVALID_CONTENT_LENGTH") return send(res, 400, { error: "Content-Length non valido." });
    if (error.message === "UNSUPPORTED_CONTENT_TYPE") return send(res, 415, { error: "È richiesto Content-Type application/json." });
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
  } finally {
    if (isChatRequest) activeChatRequests = Math.max(0, activeChatRequests - 1);
  }
});

// Bound slow headers/body delivery and idle keep-alive connections.
server.requestTimeout = 30000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;
server.maxHeadersCount = 100;

const HOST = process.env.RIVER_AI_HOST || "0.0.0.0";\nserver.listen(PORT, HOST, () => console.log("RiverSSAI Independent Core listening on " + HOST + ":" + PORT));

// Graceful shutdown: stop accepting requests and release PostgreSQL connections.
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("RiverSSAI shutdown requested: " + signal);
  const forced = setTimeout(() => {
    console.error("Shutdown timeout; exiting.");
    process.exit(1);
  }, 10000);
  forced.unref();
  server.close(async (err) => {
    try {
      await pool.end();
      clearTimeout(forced);
      if (err) {
        console.error("HTTP server shutdown error:", err.message);
        process.exitCode = 1;
      }
      process.exit();
    } catch (error) {
      console.error("Database shutdown error:", error.message);
      process.exit(1);
    }
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
