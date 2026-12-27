// RiverSSAI worker — modelli propri (Fase 3 piano agenti).
// Runtime indipendente: Nova + specialisti su modello locale via Ollama
// (API compatibile OpenAI). Nessuna dipendenza npm: solo Node >= 18.
//
// Contratto con il core RiverSpend (pages/api/river-ai/chat.js standalone):
//   GET  /ready    -> { ok, service, provider, model, providers[] }
//   POST /v1/chat  -> { answer, provider, model, agent, agentsUsed, teamSize }
// Autenticazione: header Authorization: Bearer <RIVER_AI_ADMIN_TOKEN>.
//
// Variabili: PORT, RIVER_AI_ADMIN_TOKEN, OLLAMA_URL (default http://127.0.0.1:11434),
// RIVER_AI_LOCAL_MODEL (default qwen2.5:7b-instruct), RIVER_AI_LOCAL_MODEL_SMALL.
import http from "node:http";

const PORT = Number(process.env.PORT || 8787);
const ADMIN_TOKEN = process.env.RIVER_AI_ADMIN_TOKEN || "";
const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const MODEL = process.env.RIVER_AI_LOCAL_MODEL || "qwen2.5:7b-instruct";
const MODEL_SMALL = process.env.RIVER_AI_LOCAL_MODEL_SMALL || MODEL;

const SPECIALISTS = {
  tech: "Ingegneria software e sistemi: architettura, codice, API, database, test e deployment.",
  design: "Design e creatività: UI/UX, identità visiva, storyboard e 3D.",
  business: "Strategia d'impresa: vendite, margini, costi, ricavi e scenari operativi.",
  finance: "Analisi finanziaria: flussi di cassa, budget e rischi. Non impartire ordini d'investimento.",
  control: "Sicurezza e qualità: threat modeling, privacy, casi limite e verifiche.",
  research: "Ricerca documentale: separa evidenze, ipotesi e informazioni mancanti.",
  marketing: "Marketing: posizionamento, campagne e misurazione; niente promesse ingannevoli.",
  product: "Gestione prodotto: requisiti, priorità e criteri di rilascio.",
  data: "Analisi dati: metriche e qualità dei dati; non inventare dataset.",
  operations: "Operations: procedure, flussi di lavoro e miglioramento continuo."
};

const BASE_PROMPT = `Sei RiverSSAI, la rete di intelligenze coordinata da Nova per l'ecosistema RiverSpend.
Parla in italiano, chiaro e concreto. Distingui fatti verificati, ipotesi e proposte.
Non chiedere password, chiavi API o codici. Nessuna azione irreversibile senza approvazione esplicita del proprietario.`;

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function authorized(req) {
  if (!ADMIN_TOKEN) return false;
  return (req.headers.authorization || "") === "Bearer " + ADMIN_TOKEN;
}

async function callLocalModel(model, messages, maxTokens = 700) {
  const response = await fetch(OLLAMA_URL + "/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, temperature: 0.25, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(180000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || ("Modello locale non disponibile: HTTP " + response.status));
  const answer = payload?.choices?.[0]?.message?.content;
  if (!answer?.trim()) throw new Error("Il modello locale ha restituito una risposta vuota.");
  return answer.trim();
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET" && url.pathname === "/ready") {
      let ok = false;
      try {
        const probe = await fetch(OLLAMA_URL + "/api/tags", { signal: AbortSignal.timeout(5000) });
        ok = probe.ok;
      } catch {}
      return send(res, ok ? 200 : 503, {
        ok, service: "RiverSSAI", provider: "ollama-local", model: MODEL,
        providers: [{ id: "ollama-local", configured: ok, model: MODEL }],
        status: ok ? "ready" : "not-ready"
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/chat") {
      if (!authorized(req)) return send(res, 401, { error: "Token worker non valido." });
      const body = await readJson(req);
      const messages = (Array.isArray(body.messages) ? body.messages : [])
        .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
      if (!messages.length) return send(res, 400, { error: "Messaggio mancante." });
      const agent = String(body.agent || "nova");
      const latest = messages[messages.length - 1].content;

      if (agent === "team") {
        const size = [2, 4, 8, 10, 20, 30].includes(Number(body.teamSize)) ? Number(body.teamSize) : 4;
        const roster = Object.keys(SPECIALISTS).slice(0, Math.min(size, 10));
        const reports = [];
        for (const specialist of roster) {
          try {
            const report = await callLocalModel(MODEL_SMALL, [
              { role: "system", content: BASE_PROMPT + "\nRUOLO SPECIALISTA: " + SPECIALISTS[specialist] + "\nRapporto sintetico: priorità, un rischio, verifica essenziale." },
              { role: "user", content: latest }
            ], 300);
            reports.push({ specialist, report });
          } catch (error) {
            reports.push({ specialist, report: "(non disponibile: " + error.message + ")" });
          }
        }
        const answer = await callLocalModel(MODEL, [
          { role: "system", content: BASE_PROMPT + "\nSei NOVA, coordinatrice. Confronta i rapporti e restituisci decisione, piano, rischi e verifiche." },
          { role: "user", content: "RICHIESTA:\n" + latest + "\n\nRAPPORTI:\n" + reports.map((r) => "AGENTE " + r.specialist.toUpperCase() + ":\n" + r.report).join("\n\n") }
        ], 900);
        return send(res, 200, { answer, provider: "ollama-local", model: MODEL, agent, agentsUsed: ["nova", ...roster], teamSize: roster.length, memory: "none" });
      }

      const role = SPECIALISTS[agent] || "Coordinatrice generale: scomponi il problema, assegna priorità, integra i risultati e dichiara le incertezze.";
      const answer = await callLocalModel(MODEL, [
        { role: "system", content: BASE_PROMPT + "\nRUOLO ATTIVO: " + role },
        ...messages
      ], 900);
      return send(res, 200, { answer, provider: "ollama-local", model: MODEL, agent, agentsUsed: [agent], teamSize: 1, memory: "none" });
    }
    return send(res, 404, { error: "Endpoint non trovato." });
  } catch (error) {
    return send(res, 503, { error: error.message || "Worker RiverSSAI non disponibile." });
  }
});

server.listen(PORT, () => {
  console.log("RiverSSAI worker su porta " + PORT + " modello " + MODEL + " ollama " + OLLAMA_URL);
});
