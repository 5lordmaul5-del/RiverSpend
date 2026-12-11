const DEFAULT_MODEL = "claude-sonnet-4-5";
const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";
const MAX_TIMEOUT_MS = 120000;

export function anthropicStatus(env = process.env) {
  return {
    id: "anthropic",
    configured: Boolean(env.ANTHROPIC_API_KEY),
    model: env.ANTHROPIC_MODEL || DEFAULT_MODEL
  };
}

export async function callAnthropic(messages, maxTokens = 1200, options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetch || globalThis.fetch;
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_NOT_CONFIGURED");
  if (typeof fetchImpl !== "function") throw new Error("FETCH_UNAVAILABLE");
  if (!Array.isArray(messages) || messages.length === 0) throw new Error("MESSAGES_REQUIRED");

  const system = messages.filter((item) => item?.role === "system")
    .map((item) => String(item.content || "")).join("\n\n");
  const conversation = messages.filter((item) => item?.role !== "system")
    .map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: String(item.content || "")
    }));
  if (!conversation.length) throw new Error("USER_MESSAGE_REQUIRED");

  const requestedTimeout = Number(options.timeoutMs || env.RIVER_AI_PROVIDER_TIMEOUT_MS || 90000);
  const timeoutMs = Number.isFinite(requestedTimeout)
    ? Math.max(10000, Math.min(MAX_TIMEOUT_MS, requestedTimeout))
    : 90000;
  const response = await fetchImpl(API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": API_VERSION
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: Math.max(1, Math.min(8192, Number(maxTokens) || 1200)),
      ...(system ? { system } : {}),
      messages: conversation
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("Anthropic HTTP " + response.status);
    error.status = response.status;
    throw error;
  }
  const answer = Array.isArray(data?.content)
    ? data.content.filter((part) => part?.type === "text").map((part) => part.text || "").join("").trim()
    : "";
  if (!answer) throw new Error("ANTHROPIC_EMPTY_RESPONSE");
  return { answer, provider: "anthropic", model: env.ANTHROPIC_MODEL || DEFAULT_MODEL };
}
