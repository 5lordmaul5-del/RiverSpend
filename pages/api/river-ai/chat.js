import { createClient } from "@supabase/supabase-js";
import { createOwnerAuthClient, RIVERSPEND_OWNER_USER_ID } from "../../../lib/river-ai-owner";

const MODEL_DEFAULT = "openai/gpt-oss-20b";
const MAX_AGENTS = 30;
const MAX_MESSAGE_CHARS = 4000;
const MAX_HISTORY = 16;
const MAX_PARALLEL = 3; // squadra leggermente più reattiva, con limite prudente del provider

const AGENTS = {
  nova: "Coordinatrice generale: scomponi il problema, assegna priorità, integra i risultati e dichiara le incertezze.",
  tech: "Ingegneria software e sistemi: architettura, codice, API, database, test e deployment.",
  design: "Design e creatività: UI/UX, identità visiva, immagini, video, storyboard e 3D.",
  robotics: "Robotica: sensori, attuatori, elettronica, firmware, simulazioni e sicurezza fisica.",
  science: "Scienza e calcolo: matematica, fisica, statistica, simulazioni e controlli dimensionali.",
  memory: "Gestione della conoscenza: organizza requisiti, decisioni, versioni e informazioni fornite.",
  control: "Sicurezza e qualità: threat modeling, vulnerabilità, privacy, casi limite e verifiche.",
  business: "Strategia d'impresa: vendite, margini, costi, ricavi, clienti e scenari operativi.",
  finance: "Analisi finanziaria: flussi di cassa, budget, rischio, diversificazione e scenari. Non impartire ordini d'investimento.",
  markets: "Ricerca mercati e token: fondamentali, liquidità, volatilità, tokenomics e rischi. Non inventare dati live né promettere rendimenti.",
  payments: "Architettura dei pagamenti: checkout, PSP, bonifici, carte, wallet, rimborsi, riconciliazione, frodi e chargeback. Progetta flussi e controlli, ma non inviare pagamenti né movimentare fondi.",
  data: "Analisi dati: pulizia, metriche, dashboard, qualità dei dati e interpretazione statistica; non inventare dataset.",
  ai: "Ricerca e sviluppo AI: valutazione modelli, prompt, retrieval, valutazioni e limiti; non dichiarare capacità non testate.",
  cloud: "Infrastruttura cloud: architettura, hosting, scalabilità, backup, costi e continuità operativa.",
  cyber: "Cybersecurity difensiva: modellazione minacce, hardening, gestione vulnerabilità e risposta agli incidenti; solo attività autorizzate.",
  quality: "Quality assurance: piani di test, test funzionali, regressione, casi limite e criteri di accettazione.",
  product: "Gestione prodotto: requisiti, priorità, roadmap, dipendenze e criteri di rilascio.",
  marketing: "Marketing: posizionamento, campagne, segmentazione, comunicazione e misurazione; niente promesse ingannevoli.",
  sales: "Vendite e partnership: processi commerciali, offerte, canali, negoziazione e relazioni.",
  support: "Assistenza clienti: procedure, FAQ, gestione reclami, tono empatico e risoluzione problemi.",
  legal: "Analisi normativa e conformità: individua questioni da verificare con professionisti abilitati; non sostituisce consulenza legale.",
  logistics: "Logistica: spedizioni, corrieri, tracking, resi, tempi e costi di consegna.",
  supply: "Fornitori e inventario: approvvigionamento, scorte, disponibilità, riordino e rischio fornitori.",
  automation: "Automazione dei processi: flussi, integrazioni, trigger, controlli e approvazioni umane.",
  research: "Ricerca documentale: formula quesiti, valuta fonti, separa evidenze, ipotesi e informazioni mancanti.",
  content: "Contenuti editoriali: testi, guide, descrizioni prodotto, tono di voce e revisione.",
  localization: "Localizzazione internazionale: traduzioni contestuali, valute, formati, usi locali e adattamento mercati.",
  accessibility: "Accessibilità digitale: WCAG, navigazione da tastiera, contrasto, screen reader e inclusività.",
  sustainability: "Sostenibilità: impatti ambientali, efficienza risorse, pratiche circolari e indicatori verificabili.",
  operations: "Operations: procedure, flussi di lavoro, ruoli, capacità, rischi e miglioramento continuo.",
  documentation: "Documentazione tecnica e operativa: manuali, changelog, procedure, tracciabilità e passaggio consegne.",
};

const BASE_PROMPT = `Sei RiverSSAI 10.0, la rete di intelligenze coordinata da Nova per l'ecosistema RiverSpend. Nova opera come coordinatrice strategica: seleziona competenze pertinenti, confronta analisi e rende espliciti priorità, dipendenze e criteri di verifica.
Parla in italiano, con tono chiaro, concreto e comprensibile. Se l'utente è il proprietario RiverSpend, rivolgiti a lui come CEO o Proprietario quando pertinente. Non chiedere mai di dimostrare l'identità. L'utente non è necessariamente uno sviluppatore.
RiverSpend comprende RiverSpendShop, Market, Pay, Shield, Box, Fidelity, Oracle, Experience, Recovery, Park, TV, Ecology, Fortress e RiverSpaceSignals.
Gli agenti sono istanze coordinate dello stesso servizio AI, non copie autonome coscienti. Il numero di agenti è limitato dalle risorse, dai limiti del provider e dai costi.
Distingui sempre fatti verificati, ipotesi e proposte. Non affermare di aver navigato, eseguito calcoli esterni, modificato sistemi o controllato dati live se non è avvenuto.
Non promettere sicurezza impenetrabile, capacità illimitata o previsioni certe. Progetta difesa a livelli, monitoraggio, backup, test e risposta agli incidenti.
Per mercati e token usa scenari probabilistici, dati con data e fonte quando disponibili, rischi e possibili perdite. Non garantire profitti e non eseguire investimenti o transazioni.
Non chiedere password, chiavi API o codici. Non esporre segreti o dati di altri utenti.
Nessuna azione irreversibile, modifica a pagamenti, trasferimento di fondi, investimento, pubblicazione o cancellazione senza approvazione esplicita dell'amministratore.
Quando i dati non bastano, dillo e indica cosa occorre verificare.`;

function json(res, status, body) {
  return res.status(status).json(body);
}

// Basic per-IP rate limit. RiverSSAI is open by owner's decision; this only
// protects the AI provider quota from abuse, it is not an access block.
const RATE_BUCKETS = new Map();
function rateLimited(req, limit) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const bucket = (RATE_BUCKETS.get(ip) || []).filter((t) => now - t < windowMs);
  if (bucket.length >= limit) { RATE_BUCKETS.set(ip, bucket); return true; }
  bucket.push(now);
  RATE_BUCKETS.set(ip, bucket);
  return false;
}

function normalizeAgent(value) {
  return Object.prototype.hasOwnProperty.call(AGENTS, value) ? value : "nova";
}

const AGENT_SIGNALS = {
  tech: ["codice", "bug", "errore", "api", "svilupp", "programmaz", "javascript", "typescript", "frontend", "backend", "deploy", "github"],
  design: ["design", "grafica", "logo", "immagine", "video", "ui", "ux", "interfaccia", "banner", "colore"],
  robotics: ["robot", "droid", "sensore", "motore", "elettronica", "firmware", "3d"],
  science: ["scienza", "matematica", "fisica", "formula", "calcolo", "statistica", "simulazione"],
  memory: ["memoria", "ricorda", "storico", "archivio", "decisioni", "versione", "contesto"],
  control: ["sicurezza", "privacy", "protezione", "rischio", "permessi", "accesso", "gdpr"],
  business: ["azienda", "impresa", "strategia", "business", "modello", "margine", "ricavi"],
  finance: ["budget", "bilancio", "cassa", "costi", "finanza", "prevision", "flussi"],
  markets: ["mercato", "borsa", "token", "crypto", "liquidita", "volatilita", "invest"],
  payments: ["pagamento", "paypal", "carta", "checkout", "bonifico", "wallet", "rimborso", "stripe"],
  data: ["dati", "database", "sql", "analisi", "dashboard", "metriche", "report"],
  ai: ["intelligenza artificiale", "modello ai", "prompt", "llm", "agente", "machine learning", "nova"],
  cloud: ["cloud", "server", "hosting", "scalabilita", "backup", "infrastruttura", "vercel", "supabase"],
  cyber: ["cyber", "hacker", "attacco", "vulnerabilita", "crittografia", "enigma", "autenticazione"],
  quality: ["test", "qualita", "collaudo", "verifica", "regressione", "controllo", "funziona"],
  product: ["prodotto", "funzione", "roadmap", "priorita", "requisito", "rilascio"],
  marketing: ["marketing", "pubblicita", "campagna", "brand", "promozione", "social"],
  sales: ["vendita", "commerciale", "partner", "cliente", "offerta", "commissione"],
  support: ["assistenza", "supporto", "reclamo", "faq", "problema cliente"],
  legal: ["legge", "normativa", "contratto", "privacy policy", "conformita", "partita iva", "fiscale"],
  logistics: ["spedizione", "corriere", "consegna", "tracking", "reso", "logistica"],
  supply: ["fornitore", "magazzino", "scorte", "inventario", "approvvigionamento"],
  automation: ["automazione", "automatico", "workflow", "integrazione", "trigger"],
  research: ["ricerca", "fonti", "documentazione", "confronta", "studia", "approfondisci"],
  content: ["testo", "scrivi", "articolo", "descrizione", "contenuto", "copywriting"],
  localization: ["traduzione", "lingua", "internazionale", "paese", "valuta", "localizzazione"],
  accessibility: ["accessibilita", "screen reader", "wcag", "tastiera", "contrasto"],
  sustainability: ["ambiente", "ecologia", "sostenibilita", "riciclo", "impatto"],
  operations: ["organizzazione", "processo", "operazioni", "procedura", "gestione"],
  documentation: ["manuale", "documenta", "istruzioni", "guida", "changelog"]
};

function chooseTeam(agent, requestedSize, prompt = "") {
  if (agent !== "team") return [normalizeAgent(agent)];
  const size = [2, 4, 8, 10, 20, 30].includes(Number(requestedSize)) ? Number(requestedSize) : 4;
  const roster = Object.keys(AGENT_SIGNALS);
  const normalizedPrompt = String(prompt).toLocaleLowerCase("it");
  const ranked = roster.map((name, index) => {
    const score = AGENT_SIGNALS[name].reduce((total, signal) => total + (normalizedPrompt.includes(signal) ? 1 : 0), 0);
    return { name, score, index };
  });
  ranked.sort((a, b) => b.score - a.score || a.index - b.index);
  const selected = ranked.slice(0, Math.min(size, MAX_AGENTS)).map((item) => item.name);
  return selected;
}

async function callModel(apiKey, model, messages, maxTokens = 850) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.25,
        max_tokens: maxTokens
      }),
      signal: controller.signal
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload?.error?.message || "Provider AI non disponibile.");
      error.status = response.status;
      error.retryAfter = Number(response.headers.get("retry-after")) || 0;
      throw error;
    }
    const answer = payload?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) throw new Error("Il modello ha restituito una risposta vuota.");
    return answer.trim();
  } finally {
    clearTimeout(timeout);
  }
}

const FALLBACK_MODEL = process.env.RIVER_AI_FALLBACK_MODEL || "llama-3.1-8b-instant";

// On provider rate limit (429): wait briefly and retry once, then fall back
// to a smaller model with its own quota instead of failing the chat.
async function callModelResilient(apiKey, model, messages, maxTokens) {
  try {
    return await callModel(apiKey, model, messages, maxTokens);
  } catch (error) {
    if (error?.status !== 429) throw error;
    const waitMs = Math.min(Math.max((error.retryAfter || 5) * 1000, 2000), 12000);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    try {
      return await callModel(apiKey, model, messages, maxTokens);
    } catch (retryError) {
      if (retryError?.status !== 429 || model === FALLBACK_MODEL) throw retryError;
      return callModel(apiKey, FALLBACK_MODEL, messages, Math.min(maxTokens, 700));
    }
  }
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

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Metodo non consentito." });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  if (!supabaseUrl || !publishableKey) {
    return json(res, 503, { error: "Configurazione Supabase client incompleta." });
  }

  // Open access by owner's decision: login is optional. A valid session
  // only enables the personal memory; it is not an entry requirement.
  const authHeader = req.headers.authorization || "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  let user = null;
  if (accessToken) {
    const authClient = createOwnerAuthClient(createClient, supabaseUrl, publishableKey);
    const { data } = await authClient.auth.getUser(accessToken).catch(() => ({ data: null }));
    user = data?.user || null;
  }
  const isOwner = Boolean(user && user.id === RIVERSPEND_OWNER_USER_ID);
  if (rateLimited(req, user ? 60 : 20)) {
    res.setHeader("Retry-After", "600");
    return json(res, 429, { error: "Troppe richieste. Attendi qualche minuto e riprova." });
  }

  const adminClient = serviceKey ? createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  }) : null;
  if (process.env.RIVER_AI_BACKEND !== "standalone" && (!adminClient || !groqKey)) {
    return json(res, 503, { error: "Backend River AI classico non configurato. Attiva il gateway standalone o configura le credenziali server." });
  }

  const body = req.body || {};
  const messages = Array.isArray(body.messages) ? body.messages.slice(-MAX_HISTORY) : [];
  const safeMessages = messages
    .filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .map((item) => ({ role: item.role, content: item.content.slice(0, MAX_MESSAGE_CHARS) }));
  if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== "user") {
    return json(res, 400, { error: "Scrivi prima una richiesta." });
  }

  const agent = body.agent === "team" ? "team" : normalizeAgent(body.agent);
  const team = chooseTeam(agent, body.teamSize, safeMessages[safeMessages.length - 1].content);
  const model = process.env.RIVER_AI_MODEL || MODEL_DEFAULT;

  try {
    // Optional production gateway to the independent RiverSSAI core.
    // The browser never receives the runtime URL or its administrator token.
    if (process.env.RIVER_AI_BACKEND === "standalone") {
      const runtimeUrl = process.env.RIVER_AI_STANDALONE_URL;
      const runtimeToken = process.env.RIVER_AI_ADMIN_TOKEN;
      if (!runtimeUrl || !runtimeToken || runtimeToken.length < 32) {
        return json(res, 503, { error: "Gateway RiverSSAI non configurato. Controllare le variabili server." });
      }
      let endpoint;
      try {
        endpoint = new URL("/v1/chat", runtimeUrl);
        if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
          throw new Error("Invalid runtime URL");
        }
      } catch {
        return json(res, 503, { error: "Indirizzo del runtime RiverSSAI non valido." });
      }
      const runtimeResponse = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + runtimeToken
        },
        body: JSON.stringify({
          messages: safeMessages,
          agent,
          teamSize: body.teamSize,
          trustedContext: {
            role: isOwner ? "ceo_owner" : user ? "riverspend_user" : "guest",
            identityVerified: Boolean(user),
            verificationSource: user ? "RiverSpend server authentication" : "none"
          }
        }),
        signal: AbortSignal.timeout(100000),
        cache: "no-store"
      });
      const runtimePayload = await runtimeResponse.json().catch(() => ({}));
      if (!runtimeResponse.ok) {
        if (runtimeResponse.status === 429) res.setHeader("Retry-After", runtimeResponse.headers.get("retry-after") || "60");
        const status = [400, 429, 502, 503, 504].includes(runtimeResponse.status) ? runtimeResponse.status : 503;
        return json(res, status, {
          error: runtimePayload?.error || "Il runtime RiverSSAI non è momentaneamente disponibile."
        });
      }
      if (typeof runtimePayload.answer !== "string" || !runtimePayload.answer.trim()) {
        return json(res, 502, { error: "Nova non ha restituito una risposta valida." });
      }
      return json(res, 200, {
        answer: runtimePayload.answer.trim(),
        provider: runtimePayload.provider || "ollama-local",
        model: runtimePayload.model || "modello locale",
        agent: runtimePayload.agent || agent,
        agentsUsed: Array.isArray(runtimePayload.agentsUsed) ? runtimePayload.agentsUsed : [agent],
        teamSize: Number(runtimePayload.teamSize || 1),
        memorySaved: runtimePayload.memory === "saved",
        backend: "riverssai-independent-core"
      });
    }

    let memories = [];
    if (user) {
      const { data, error: memoryReadError } = await adminClient
        .from("river_ai_memories")
        .select("title,content,category,created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(12);
      if (memoryReadError) console.error("River AI memory read failed:", memoryReadError.message);
      memories = data || [];
    }
    const memoryContext = (memories || [])
      .map((item) => "[" + (item.category || "nota") + "] " + (item.title || "") + ": " + (item.content || "").slice(0, 350))
      .join("\n")
      .slice(0, 2600);

    const latestPrompt = safeMessages[safeMessages.length - 1].content;
    let answer;
    let agentsUsed = team;

    if (agent === "team") {
      // La Squadra usa un contesto compatto per rispettare il limite TPM del provider.
      const teamHistory = safeMessages.slice(-4);
      const teamMemory = memoryContext.slice(0, 900);
      const reports = await runWithLimit(team, MAX_PARALLEL, async (specialist) => {
        const report = await callModelResilient(groqKey, model, [
          { role: "system", content: BASE_PROMPT + "\nRUOLO SPECIALISTA: " + AGENTS[specialist] + "\nFornisci un rapporto sintetico: priorità, un rischio e verifica essenziale." },
          ...(teamMemory ? [{ role: "system", content: "CONTESTO PRIVATO RIVERSPEND (sintesi):\n" + teamMemory }] : []),
          ...teamHistory
        ], 300);
        return { specialist, report };
      });
      const synthesis = await callModelResilient(groqKey, model, [
        { role: "system", content: BASE_PROMPT + "\nSei NOVA, coordinatrice. Confronta i rapporti, risolvi le contraddizioni senza nasconderle e restituisci decisione, piano, rischi e verifiche." },
        { role: "user", content: "RICHIESTA:\n" + latestPrompt + "\n\nRAPPORTI SPECIALISTI:\n" + reports.map((item) => "AGENTE " + item.specialist.toUpperCase() + ":\n" + item.report).join("\n\n") }
      ], 900);
      answer = synthesis;
      agentsUsed = ["nova", ...team];
    } else {
      answer = await callModelResilient(groqKey, model, [
        { role: "system", content: BASE_PROMPT + "\nRUOLO ATTIVO: " + AGENTS[agent] },
        ...(memoryContext ? [{ role: "system", content: "MEMORIA PRIVATA RIVER AI:\n" + memoryContext }] : []),
        ...safeMessages
      ], 1000);
    }

    let memoryWriteError = null;
    if (user) {
      const memoryRows = [
        { user_id: user.id, title: "Messaggio utente", content: latestPrompt, category: "conversation", source: "river-ai-chat", importance: 3 },
        { user_id: user.id, title: "Risposta River AI", content: answer.slice(0, 6000), category: "conversation", source: "river-ai-chat", importance: 2 }
      ];
      const result = await adminClient.from("river_ai_memories").insert(memoryRows);
      memoryWriteError = result.error;
      if (memoryWriteError) console.error("River AI memory write failed:", memoryWriteError.message);
    }

    return json(res, 200, {
      answer,
      model,
      agent,
      agentsUsed,
      teamSize: agent === "team" ? team.length : 1,
      memorySaved: Boolean(user) && !memoryWriteError,
      limits: { maxAgents: MAX_AGENTS, maxParallel: MAX_PARALLEL }
    });
  } catch (error) {
    console.error("River AI request failed:", error?.message || "unknown");
    if (error?.status === 429) {
      const waitMatch = String(error?.message || "").match(/try again in ([0-9.]+)s/i);
      const waitSeconds = waitMatch ? Math.ceil(Number(waitMatch[1])) : 20;
      res.setHeader("Retry-After", String(waitSeconds));
      return json(res, 429, { error: "Il motore AI ha raggiunto il limite temporaneo di richieste. Attendi circa " + waitSeconds + " secondi e riprova: la conversazione non è persa." });
    }
    if (error?.name === "AbortError") return json(res, 504, { error: "La richiesta ha superato il tempo massimo. Riprova con una richiesta più breve." });
    return json(res, 502, { error: "Servizio AI temporaneamente non disponibile. La richiesta può essere ripetuta." });
  }
}
