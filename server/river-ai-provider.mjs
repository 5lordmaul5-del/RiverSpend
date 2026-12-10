// Multi-provider inference gateway for RiverSSAI.
// Secrets stay in server-side environment variables; never expose them to the browser.
const ORDER = [...new Set((process.env.RIVER_AI_PROVIDER_ORDER || "gemini,groq,ollama")
  .split(",").map((item) => item.trim().toLowerCase()).filter((item) => ["gemini","groq","ollama"].includes(item)))];
const LOCAL_URL = process.env.RIVER_AI_LOCAL_URL || "http://ollama:11434/v1/chat/completions";
const LOCAL_MODEL = process.env.RIVER_AI_LOCAL_MODEL || "qwen2.5:7b";
const GEMINI_MODEL = process.env.RIVER_AI_GEMINI_MODEL || "gemini-2.5-flash";
const GROQ_MODEL = process.env.RIVER_AI_GROQ_MODEL || "llama-3.3-70b-versatile";
const TIMEOUT_MS = Math.max(10000, Math.min(120000, Number(process.env.RIVER_AI_PROVIDER_TIMEOUT_MS || 90000)));

function available(provider) {
  if (provider === "gemini") return Boolean(process.env.GEMINI_API_KEY);
  if (provider === "groq") return Boolean(process.env.GROQ_API_KEY);
  return Boolean(LOCAL_URL && LOCAL_MODEL);
}
function extractOpenAI(data) {
  const value = data?.choices?.[0]?.message?.content;
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map((part) => part?.text || "").join("").trim();
  return "";
}
async function requestJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Provider HTTP " + response.status);
  return data;
}
async function callGemini(messages, maxTokens) {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\\n\\n");
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "") }]
  }));
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(GEMINI_MODEL) + ":generateContent?key=" + encodeURIComponent(process.env.GEMINI_API_KEY);
  const data = await requestJson(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: { temperature: 0.25, maxOutputTokens: maxTokens }
    })
  });
  const answer = data?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!answer) throw new Error("Gemini returned an empty response.");
  return answer;
}
async function callOpenAICompatible(url, apiKey, model, messages, maxTokens) {
  const data = await requestJson(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(apiKey ? { Authorization: "Bearer " + apiKey } : {}) },
    body: JSON.stringify({ model, messages, temperature: 0.25, max_tokens: maxTokens })
  });
  const answer = extractOpenAI(data);
  if (!answer) throw new Error("Provider returned an empty response.");
  return answer;
}
async function callOllama(messages, maxTokens) {
  return callOpenAICompatible(LOCAL_URL, null, LOCAL_MODEL, messages, maxTokens);
}
export function providerStatus() {
  return {
    defaultOrder: ORDER,
    providers: [
      { id: "gemini", configured: available("gemini"), model: GEMINI_MODEL },
      { id: "groq", configured: available("groq"), model: GROQ_MODEL },
      { id: "ollama", configured: available("ollama"), model: LOCAL_MODEL },
      { id: "meta-llama", configured: available("groq") || available("ollama"), model: GROQ_MODEL + " (via Groq) / " + LOCAL_MODEL + " (via Ollama)" }
    ]
  };
}
export async function callRoutedModel(messages, maxTokens = 900) {
  const failures = [];
  const order = ORDER.length ? ORDER : ["ollama"];
  for (const provider of order) {
    if (!available(provider)) continue;
    try {
      let answer;
      let model;
      if (provider === "gemini") {
        answer = await callGemini(messages, maxTokens);
        model = GEMINI_MODEL;
      } else if (provider === "groq") {
        answer = await callOpenAICompatible("https://api.groq.com/openai/v1/chat/completions", process.env.GROQ_API_KEY, GROQ_MODEL, messages, maxTokens);
        model = GROQ_MODEL;
      } else {
        answer = await callOllama(messages, maxTokens);
        model = LOCAL_MODEL;
      }
      return { answer, provider, model, fallback: failures.length > 0, failures };
    } catch (error) {
      failures.push({ provider, error: String(error?.message || error).slice(0, 180) });
    }
  }
  const error = new Error("Nessun provider AI disponibile. Configura Gemini/Groq oppure verifica Ollama locale.");
  error.failures = failures;
  throw error;
}
