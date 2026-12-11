import assert from "node:assert/strict";
import { buildRiverSteinPlan } from "../../../server/river-stein.mjs";
import { callAnthropic, anthropicStatus } from "../../../server/river-ai-anthropic.mjs";

const plan = buildRiverSteinPlan("Analizza una formula matematica e verifica il calcolo", {
  teamSize: 8,
  env: {
    ANTHROPIC_API_KEY: "test-key",
    GEMINI_API_KEY: "gemini-test",
    GROQ_API_KEY: "groq-test",
    RIVER_AI_GROQ_MODEL: "llama-3.3-70b-versatile",
    RIVER_AI_LOCAL_URL: "http://ollama.test"
  }
});
assert.equal(plan.engine, "RiverStein");
assert.equal(plan.coordinator, "nova");
assert.equal(plan.teamSize, 8);
assert.ok(plan.specialists.includes("science"));
assert.ok(plan.reviewers.includes("quality"));
assert.ok(plan.reviewers.includes("control"));
assert.deepEqual(plan.providers.map((item) => item.id), [
  "anthropic", "gemini", "groq", "ollama", "meta-llama-via-groq"
]);
assert.equal(plan.execution.mode, "plan-only");
assert.equal(plan.execution.externalCalls, false);
assert.equal(anthropicStatus({}).configured, false);
assert.throws(() => buildRiverSteinPlan(""), /RIVERSTEIN_TASK_INVALID/);
assert.throws(() => buildRiverSteinPlan("x".repeat(12001)), /RIVERSTEIN_TASK_INVALID/);

let captured;
const result = await callAnthropic([
  { role: "system", content: "Rispondi in italiano." },
  { role: "user", content: "Ciao" }
], 300, {
  env: { ANTHROPIC_API_KEY: "test-key", ANTHROPIC_MODEL: "claude-test" },
  fetch: async (url, options) => {
    captured = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ content: [{ type: "text", text: "Risposta simulata" }] }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  }
});
assert.equal(result.answer, "Risposta simulata");
assert.equal(result.provider, "anthropic");
assert.equal(captured.url, "https://api.anthropic.com/v1/messages");
assert.equal(captured.options.headers["x-api-key"], "test-key");
assert.equal(captured.body.system, "Rispondi in italiano.");
assert.equal(captured.body.model, "claude-test");
await assert.rejects(() => callAnthropic([{ role: "user", content: "test" }], 100, { env: {} }), /ANTHROPIC_NOT_CONFIGURED/);

console.log("RiverStein orchestration plan: PASS");
console.log("Provider roster and Meta Llama identity: PASS");
console.log("Anthropic adapter request/response contract: PASS");
console.log("No provider calls during planning: PASS");
