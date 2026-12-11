import { AGENTS_REGISTRY } from "../lib/riverSSAI/agentsRegistry.mjs";
import { routeToSpecialists } from "../lib/riverSSAI/router.mjs";
import { anthropicStatus } from "./river-ai-anthropic.mjs";

const MAX_SPECIALISTS = 30;
const ALLOWED_TEAM_SIZES = new Set([2, 4, 8, 10, 20, 30]);

function providerRoster(env) {
  const providers = [anthropicStatus(env)];
  if (env.GEMINI_API_KEY) providers.push({ id: "gemini", configured: true, model: env.RIVER_AI_GEMINI_MODEL || "gemini-2.5-flash" });
  if (env.GROQ_API_KEY) providers.push({ id: "groq", configured: true, model: env.RIVER_AI_GROQ_MODEL || "llama-3.3-70b-versatile" });
  if (env.RIVER_AI_LOCAL_URL || env.RIVER_AI_LOCAL_MODEL) {
    providers.push({ id: "ollama", configured: true, model: env.RIVER_AI_LOCAL_MODEL || "qwen2.5:7b" });
  }
  // Meta Llama is a model family, not a separate inference API in this gateway.
  if (env.GROQ_API_KEY && /llama/i.test(env.RIVER_AI_GROQ_MODEL || "llama-3.3-70b-versatile")) {
    providers.push({ id: "meta-llama-via-groq", configured: true, model: env.RIVER_AI_GROQ_MODEL || "llama-3.3-70b-versatile", transport: "groq" });
  }
  return providers;
}

export function buildRiverSteinPlan(task, options = {}) {
  if (typeof task !== "string" || !task.trim() || task.length > 12000) {
    throw new Error("RIVERSTEIN_TASK_INVALID");
  }
  const requested = Number(options.teamSize);
  const teamSize = ALLOWED_TEAM_SIZES.has(requested) ? requested : 4;
  const env = options.env || process.env;
  const selected = routeToSpecialists(task, Math.min(MAX_SPECIALISTS, teamSize - 1));
  const specialists = selected.filter((key) => key !== "nova" && AGENTS_REGISTRY[key]);
  const reviewers = ["quality", "control"].filter((key) => AGENTS_REGISTRY[key]);
  if (/matemat|formula|calcol|fisica|statistic/i.test(task) && AGENTS_REGISTRY.science) reviewers.push("science");

  return {
    engine: "RiverStein",
    version: "0.1.0",
    coordinator: "nova",
    task: task.trim(),
    teamSize,
    specialists: specialists.length ? specialists : ["research"],
    reviewers: [...new Set(reviewers)],
    providers: providerRoster(env),
    execution: {
      mode: "plan-only",
      externalCalls: false,
      requiresExplicitProviderConfiguration: true,
      requiresHumanApprovalForPaidInference: true
    },
    policy: [
      "Separare le analisi specialistiche dalla sintesi di Nova.",
      "Confrontare le risposte e segnalare disaccordi e incertezze.",
      "Verificare calcoli e fatti con strumenti deterministici o fonti controllabili.",
      "Non eseguire azioni irreversibili senza approvazione umana."
    ]
  };
}
