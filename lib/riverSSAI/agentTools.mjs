const MAX_SEARCH_RESULTS = 5;

export const AGENT_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "web_search",
      description: "Cerca informazioni aggiornate sul web e restituisce titoli, estratti e URL delle fonti. Usa query precise.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", minLength: 3, maxLength: 180 } },
        required: ["query"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "calculate",
      description: "Esegue un calcolo aritmetico deterministico. Supporta +, -, *, /, %, ^ e parentesi; non esegue codice.",
      parameters: {
        type: "object",
        properties: { expression: { type: "string", minLength: 1, maxLength: 180 } },
        required: ["expression"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "current_datetime",
      description: "Restituisce data e ora correnti nel fuso Europe/Rome.",
      parameters: { type: "object", properties: {}, additionalProperties: false }
    }
  },
  {
    type: "function",
    function: {
      name: "get_riverspend_status",
      description: "Controlla la raggiungibilità della configurazione RiverSSAI corrente senza leggere o restituire dati privati o segreti.",
      parameters: { type: "object", properties: {}, additionalProperties: false }
    }
  },
  {
    type: "function",
    function: {
      name: "save_memory",
      description: "Salva una nota soltanto quando l'utente ha chiesto esplicitamente di ricordarla o memorizzarla. Non salvare automaticamente conversazioni o deduzioni.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", minLength: 1, maxLength: 120 },
          content: { type: "string", minLength: 1, maxLength: 2000 },
          category: { type: "string", maxLength: 30 }
        },
        required: ["title", "content"],
        additionalProperties: false
      }
    }
  }
];

function tokenize(expression) {
  const input = String(expression || "");
  if (!input.trim() || input.length > 180) throw new Error("Espressione vuota o troppo lunga.");
  const tokens = [];
  let index = 0;
  while (index < input.length) {
    if (/\s/.test(input[index])) { index += 1; continue; }
    const rest = input.slice(index);
    const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
    if (number) {
      tokens.push({ type: "number", value: Number(number[0]) });
      index += number[0].length;
    } else if ("+-*/%^()".includes(input[index])) {
      tokens.push({ type: "operator", value: input[index] });
      index += 1;
    } else {
      throw new Error("Carattere non consentito nell'espressione.");
    }
    if (tokens.length > 100) throw new Error("Espressione troppo complessa.");
  }
  return tokens;
}

export function safeCalculate(expression) {
  const tokens = tokenize(expression);
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  function primary() {
    const token = take();
    if (!token) throw new Error("Espressione incompleta.");
    if (token.type === "number") return token.value;
    if (token.value === "(") {
      const value = addSub();
      if (take()?.value !== ")") throw new Error("Parentesi non bilanciate.");
      return value;
    }
    throw new Error("Numero o parentesi attesi.");
  }

  function power() {
    const base = primary();
    if (peek()?.value === "^") {
      take();
      const exponent = unary();
      if (Math.abs(exponent) > 12) throw new Error("Esponente oltre il limite consentito.");
      return base ** exponent;
    }
    return base;
  }

  function unary() {
    if (peek()?.value === "+") { take(); return unary(); }
    if (peek()?.value === "-") { take(); return -unary(); }
    return power();
  }

  function mulDiv() {
    let value = unary();
    while (["*", "/", "%"].includes(peek()?.value)) {
      const operator = take().value;
      const right = unary();
      if ((operator === "/" || operator === "%") && right === 0) throw new Error("Divisione per zero non consentita.");
      if (operator === "*") value *= right;
      if (operator === "/") value /= right;
      if (operator === "%") value %= right;
    }
    return value;
  }

  function addSub() {
    let value = mulDiv();
    while (["+", "-"].includes(peek()?.value)) {
      const operator = take().value;
      const right = mulDiv();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  const result = addSub();
  if (position !== tokens.length) throw new Error("Parte dell'espressione non riconosciuta.");
  if (!Number.isFinite(result) || Math.abs(result) > 1e100) throw new Error("Risultato fuori dai limiti numerici.");
  return result;
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripHtml(value) {
  return decodeHtml(String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

async function webSearch(query) {
  const cleanQuery = String(query || "").trim().slice(0, 180);
  if (cleanQuery.length < 3) return { ok: false, error: "La ricerca deve contenere almeno 3 caratteri." };
  const url = "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(cleanQuery);
  const response = await fetch(url, {
    headers: { "user-agent": "RiverSSAI/1.0 (web research)" },
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) return { ok: false, error: "Il servizio di ricerca non è disponibile.", status: response.status };
  const html = await response.text();
  const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  const results = [];
  for (const match of anchors) {
    const attributes = match[1] || "";
    if (!/\bclass=["'][^"']*result__a/i.test(attributes)) continue;
    const hrefMatch = attributes.match(/\bhref=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    let href = decodeHtml(hrefMatch[1]);
    try {
      const parsed = new URL(href, "https://duckduckgo.com");
      if (parsed.hostname.endsWith("duckduckgo.com") && parsed.pathname === "/l/") {
        href = parsed.searchParams.get("uddg") || href;
      }
      const finalUrl = new URL(href);
      if (!["http:", "https:"].includes(finalUrl.protocol)) continue;
      const title = stripHtml(match[2]);
      if (!title) continue;
      results.push({ title: title.slice(0, 240), url: finalUrl.toString() });
      if (results.length >= MAX_SEARCH_RESULTS) break;
    } catch { /* skip malformed result links */ }
  }
  return { ok: true, query: cleanQuery, results };
}

async function riverspendStatus(context) {
  const supabaseConfigured = Boolean(context.supabaseUrl && context.serviceKey && context.adminClient);
  const groqConfigured = Boolean(context.groqKey);
  let supabaseReachable = false;
  let taskTablesReady = false;
  if (context.adminClient) {
    const memoryCheck = await context.adminClient.from("river_ai_memories").select("id", { head: true, count: "exact" });
    supabaseReachable = !memoryCheck.error;
    const [tasks, runs] = await Promise.all([
      context.adminClient.from("river_ai_tasks").select("id", { head: true, count: "exact" }),
      context.adminClient.from("river_ai_runs").select("id", { head: true, count: "exact" })
    ]);
    taskTablesReady = !tasks.error && !runs.error;
  }
  return {
    environment: context.environment || "unknown",
    supabaseConfigured,
    supabaseReachable,
    groqConfigured,
    taskAndRunTablesReady: taskTablesReady
  };
}

export async function executeAgentTool(name, args = {}, context = {}) {
  switch (name) {
    case "web_search":
      return await webSearch(args.query);
    case "calculate":
      return { ok: true, expression: String(args.expression || ""), result: safeCalculate(args.expression) };
    case "current_datetime": {
      const now = new Date();
      return {
        iso: now.toISOString(),
        local: new Intl.DateTimeFormat("it-IT", {
          timeZone: "Europe/Rome",
          dateStyle: "full",
          timeStyle: "long"
        }).format(now),
        timeZone: "Europe/Rome"
      };
    }
    case "get_riverspend_status":
      return await riverspendStatus(context);
    case "save_memory": {
      if (context.allowMemoryWrite !== true) {
        return { ok: false, error: "Salvataggio non autorizzato: l'utente non ha chiesto esplicitamente di memorizzare questa nota." };
      }
      if (!context.user?.id || !context.adminClient) {
        return { ok: false, error: "Per salvare una memoria personale devi accedere con il tuo account." };
      }
      const title = String(args.title || "").trim().slice(0, 120);
      const content = String(args.content || "").trim().slice(0, 2000);
      const category = String(args.category || "nota").trim().slice(0, 30) || "nota";
      if (!title || !content) return { ok: false, error: "Titolo e contenuto sono obbligatori." };
      const { data, error } = await context.adminClient
        .from("river_ai_memories")
        .insert({
          user_id: context.user.id,
          title,
          content,
          category,
          source: "river-ai-tool",
          importance: 4
        })
        .select("id,created_at")
        .single();
      if (error) return { ok: false, error: "Non è stato possibile salvare la memoria." };
      return { ok: true, memory: data };
    }
    default:
      return { ok: false, error: "Strumento non autorizzato." };
  }
}

export function isExplicitMemoryRequest(text) {
  const value = String(text || "");
  const asksToSave = /(?:\b(?:ricorda|ricordati|salva|memorizza|annota)\b|\btieni(?:lo)? a mente\b|\bnon dimenticare\b)/i.test(value);
  const explicitlyRefuses = /\bnon\s+(?:salvare|salva|memorizzare|memorizza|ricordare|ricorda|annotare|annota)\b/i.test(value);
  return asksToSave && !explicitlyRefuses;
}

export function limitDelegatedTasks(tasks, max = 4) {
  return Array.isArray(tasks) ? tasks.slice(0, Math.max(0, Math.min(4, Number(max) || 4))) : [];
}
