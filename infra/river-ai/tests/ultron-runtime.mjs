import assert from "node:assert/strict";
import { runUltronDeliberation } from "../../../server/ultron-runtime.mjs";

const blocked = await runUltronDeliberation("Analizza questo problema", {
  providerAdapters: {
    fake: { configured: true, model: "fake-model", invoke: async () => "non chiamare" }
  }
});
assert.equal(blocked.status, "approval_required");
assert.equal(blocked.externalCalls, 0);

const calls = [];
const result = await runUltronDeliberation("Valuta il piano tecnico", {
  allowExternalInference: true,
  timeoutMs: 2000,
  providerAdapters: {
    anthropic: {
      configured: true, model: "claude-test",
      invoke: async ({ task, agent }) => {
        calls.push(["anthropic", agent]);
        return { answer: "Il piano richiede test automatici.", model: "claude-test" };
      }
    },
    gemini: {
      configured: true, model: "gemini-test",
      invoke: async ({ task, agent }) => {
        calls.push(["gemini", agent]);
        return { answer: "Il piano richiede test automatici.", model: "gemini-test" };
      }
    },
    groq: {
      configured: true, model: "llama-test",
      invoke: async ({ task, agent }) => {
        calls.push(["groq", agent]);
        return { answer: "Prima del rilascio serve un audit di sicurezza.", model: "llama-test" };
      }
    },
    notConfigured: { configured: false, invoke: async () => { throw new Error("must not run"); } }
  },
  agents: ["tech", "quality", "control"],
  synthesize: async ({ prompt, evaluation }) => {
    assert.match(prompt, /Sei ULTRON/);
    assert.equal(evaluation.providerCount, 3);
    return "Sintesi Nova: eseguire test e audit.";
  }
});
assert.equal(result.status, "completed");
assert.equal(result.externalCalls, 4);
assert.equal(result.evaluation.contributionCount, 3);
assert.equal(result.evaluation.providerCount, 3);
assert.equal(result.evaluation.hasDisagreement, true);
assert.equal(result.synthesis, "Sintesi Nova: eseguire test e audit.");
assert.equal(calls.length, 3);

const failed = await runUltronDeliberation("Prova", {
  allowExternalInference: true,
  providerAdapters: {
    down: { configured: true, invoke: async () => { throw new Error("provider down"); } }
  }
});
assert.equal(failed.status, "all_providers_failed");
assert.equal(failed.errors.length, 1);

const noProvider = await runUltronDeliberation("Prova", {
  allowExternalInference: true,
  providerAdapters: {}
});
assert.equal(noProvider.status, "no_providers");

const timeout = await runUltronDeliberation("Timeout test", {
  allowExternalInference: true,
  timeoutMs: 1000,
  providerAdapters: {
    slow: { configured: true, invoke: () => new Promise(() => {}) }
  }
});
assert.equal(timeout.status, "all_providers_failed");
assert.match(timeout.errors[0].error, /ULTRON_PROVIDER_TIMEOUT/);

console.log("ULTRON live-inference approval guard: PASS");
console.log("Parallel provider fan-out and independent contributions: PASS");
console.log("Synthesis and disagreement reporting: PASS");
console.log("Provider failure and timeout isolation: PASS");
