const DEFAULT_ORDER = ["groq", "anthropic", "openai", "gemini", "meta"];

function providerConfig(name) {
  const prefix = "RIVER_AI_" + name.toUpperCase();
  const apiKey = process.env[prefix + "_API_KEY"] || "";
  const model = process.env[prefix + "_MODEL"] || "";
  if (!apiKey || !model) return null;
  const defaults = {
    groq: "https://api.groq.com/openai/v1/chat/completions",
    openai: "https://api.openai.com/v1/chat/completions",
    gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    anthropic: "https://api.anthropic.com/v1/messages"
  };
  const url = process.env[prefix + "_URL"] || defaults[name];
  if (!url) return null;
  return { name, apiKey, model, url };
}

function transientStatus(status) {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

async function requestProvider(provider, messages, maxTokens, timeoutMs) {
  const controller = AbortSignal.timeout(timeoutMs);
  let response;
  if (provider.name === "anthropic") {
    const system = messages.filter((item) => item.role === "system").map((item) => item.content).join("\n\n");
    const conversation = messages.filter((item) => item.role !== "system");
    response = await fetch(provider.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": provider.apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({ model: provider.model, max_tokens: maxTokens, system, messages: conversation }),
      signal: controller
    });
  } else {
    response = await fetch(provider.url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + provider.apiKey },
      body: JSON.stringify({ model: provider.model, messages, temperature: 0.25, max_tokens: maxTokens }),
      signal: controller
    });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("Provider " + provider.name + " returned HTTP " + response.status);
    error.status = response.status;
    error.retryable = transientStatus(response.status) || response.status === 401 || response.status === 403;
    throw error;
  }
  const content = provider.name === "anthropic"
    ? (Array.isArray(data.content) ? data.content.filter((part) => part.type === "text").map((part) => part.text).join("\n") : "")
    : data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    const error = new Error("Provider " + provider.name + " returned an empty answer");
    error.retryable = true;
    throw error;
  }
  return { content: content.trim(), provider: provider.name, model: provider.model };
}

/**
 * RiverSSAI remains primary. External providers are attempted only after a
 * local inference failure and only when their credentials/model are configured.
 * Provider credentials are read from environment variables and never persisted.
 */
export async function callWithRescue({ localUrl, localModel, messages, maxTokens = 900, localTimeoutMs = 90000, providerTimeoutMs = 15000 }) {
  let localError;
  try {
    const response = await fetch(localUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: localModel, messages, temperature: 0.25, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(localTimeoutMs)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      localError = new Error("Local RiverSSAI model returned HTTP " + response.status);
      localError.status = response.status;
    } else {
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content.trim()) {
        return { content: content.trim(), provider: "local", model: localModel, fallbackUsed: false };
      }
      localError = new Error("Local RiverSSAI model returned an empty answer");
    }
  } catch (error) {
    localError = error;
  }

  if (process.env.RIVER_AI_RESCUE_ENABLED !== "true") {
    const error = new Error("RiverSSAI local inference failed; external rescue is disabled");
    error.cause = localError;
    error.rescueFailures = [];
    throw error;
  }

  const configuredOrder = (process.env.RIVER_AI_RESCUE_ORDER || DEFAULT_ORDER.join(","))
    .split(",").map((name) => name.trim().toLowerCase()).filter((name, index, all) =>
      ["groq", "anthropic", "openai", "gemini", "meta"].includes(name) && all.indexOf(name) === index
    );
  const failures = [];
  for (const name of configuredOrder) {
    const provider = providerConfig(name);
    if (!provider) continue;
    try {
      const result = await requestProvider(provider, messages, maxTokens, providerTimeoutMs);
      return { ...result, fallbackUsed: true, localFailure: String(localError?.message || "local inference unavailable") };
    } catch (error) {
      failures.push({ provider: name, status: error.status || null, error: String(error.message || error) });
      if (error.retryable === false) break;
    }
  }
  const error = new Error("RiverSSAI local inference failed and no configured rescue provider completed the request");
  error.cause = localError;
  error.rescueFailures = failures;
  throw error;
}

export function hasConfiguredRescueProvider() {
  if (process.env.RIVER_AI_RESCUE_ENABLED !== "true") return false;
  const configuredOrder = (process.env.RIVER_AI_RESCUE_ORDER || DEFAULT_ORDER.join(","))
    .split(",").map((name) => name.trim().toLowerCase());
  return configuredOrder.some((name) => ["groq", "anthropic", "openai", "gemini", "meta"].includes(name) && providerConfig(name));
}
