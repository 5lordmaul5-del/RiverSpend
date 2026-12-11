import {
  createUltronMind,
  addUltronContribution,
  evaluateUltronMind,
  buildUltronSynthesisPrompt
} from "./ultron-brain.mjs";

const MAX_PARALLEL_PROVIDERS = 8;
const MAX_PROVIDER_TIMEOUT_MS = 120000;
const MAX_SYNTHESIS_TOKENS = 3000;

function boundedNumber(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

async function withTimeout(promise, timeoutMs, provider) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("ULTRON_PROVIDER_TIMEOUT:" + provider)), timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function runUltronDeliberation(task, options = {}) {
  const mind = createUltronMind(task);
  if (options.allowExternalInference !== true) {
    return {
      status: "approval_required",
      mind,
      reason: "External model inference is disabled unless explicitly authorized for this request.",
      externalCalls: 0
    };
  }

  const adapters = options.providerAdapters || {};
  const configured = Object.entries(adapters)
    .filter(([id, adapter]) => id && adapter && adapter.configured === true && typeof adapter.invoke === "function")
    .slice(0, MAX_PARALLEL_PROVIDERS);
  if (!configured.length) {
    return { status: "no_providers", mind, externalCalls: 0, errors: [] };
  }

  const timeoutMs = boundedNumber(options.timeoutMs, 45000, 1000, MAX_PROVIDER_TIMEOUT_MS);
  const maxTokens = boundedNumber(options.maxTokens, 900, 64, 4096);
  const agentAssignments = Array.isArray(options.agents) ? options.agents : ["research", "quality", "control"];

  const outcomes = await Promise.all(configured.map(async ([provider, adapter], index) => {
    const agent = agentAssignments[index % agentAssignments.length] || "research";
    try {
      const result = await withTimeout(
        Promise.resolve().then(() => adapter.invoke({
          task: mind.objective,
          agent,
          role: "independent_analysis",
          maxTokens
        })),
        timeoutMs,
        provider
      );
      const content = typeof result === "string" ? result : result?.answer;
      if (typeof content !== "string" || !content.trim()) {
        throw new Error("ULTRON_EMPTY_PROVIDER_RESPONSE");
      }
      return {
        ok: true,
        provider,
        model: String(result?.model || adapter.model || "unspecified"),
        agent,
        content: content.trim().slice(0, 12000)
      };
    } catch (error) {
      return {
        ok: false,
        provider,
        error: String(error?.message || error).slice(0, 180)
      };
    }
  }));

  for (const outcome of outcomes) {
    if (!outcome.ok) continue;
    addUltronContribution(mind, {
      provider: outcome.provider,
      model: outcome.model,
      agent: outcome.agent,
      role: "independent_analysis",
      content: outcome.content
    });
  }

  const evaluation = evaluateUltronMind(mind);
  if (!mind.contributions.length) {
    return {
      status: "all_providers_failed",
      mind,
      evaluation,
      errors: outcomes.filter((item) => !item.ok),
      externalCalls: configured.length
    };
  }

  const synthesisPrompt = buildUltronSynthesisPrompt(mind);
  let synthesis = null;
  let synthesisError = null;
  if (typeof options.synthesize === "function") {
    try {
      const result = await withTimeout(
        Promise.resolve().then(() => options.synthesize({
          prompt: synthesisPrompt,
          maxTokens: boundedNumber(options.synthesisTokens, 1400, 64, MAX_SYNTHESIS_TOKENS),
          evaluation
        })),
        timeoutMs,
        "nova-synthesis"
      );
      synthesis = typeof result === "string" ? result : result?.answer || null;
      if (typeof synthesis !== "string" || !synthesis.trim()) throw new Error("ULTRON_EMPTY_SYNTHESIS");
      synthesis = synthesis.trim().slice(0, 16000);
    } catch (error) {
      synthesisError = String(error?.message || error).slice(0, 180);
    }
  }

  return {
    status: synthesis ? "completed" : "awaiting_synthesis",
    mind,
    evaluation,
    synthesis,
    synthesisError,
    errors: outcomes.filter((item) => !item.ok),
    externalCalls: configured.length + (typeof options.synthesize === "function" ? 1 : 0)
  };
}
