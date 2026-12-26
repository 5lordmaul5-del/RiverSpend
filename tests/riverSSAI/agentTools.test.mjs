import test from "node:test";
import assert from "node:assert/strict";
import { safeCalculate, executeAgentTool, AGENT_TOOL_DEFINITIONS, isExplicitMemoryRequest, limitDelegatedTasks } from "../../lib/riverSSAI/agentTools.mjs";
import { resolveGroqModel } from "../../lib/riverSSAI/modelConfig.mjs";

test("safe calculator respects arithmetic precedence and parentheses", () => {
  assert.equal(safeCalculate("2 + 3 * 4"), 14);
  assert.equal(safeCalculate("(2 + 3) * 4"), 20);
  assert.equal(safeCalculate("2 ^ 3 ^ 2"), 512);
  assert.equal(safeCalculate("-2^2"), -4);
  assert.equal(safeCalculate("10 / 4"), 2.5);
});

test("safe calculator rejects code, malformed expressions and unsafe operations", () => {
  for (const expression of ["process.exit()", "1 / 0", "2 +", "2 ** 3", "2 ^ 99", "1; alert(1)"]) {
    assert.throws(() => safeCalculate(expression));
  }
});

test("tool registry exposes only the intended first-phase tools", () => {
  const names = AGENT_TOOL_DEFINITIONS.map((item) => item.function.name);
  assert.deepEqual(names, ["web_search", "calculate", "current_datetime", "get_riverspend_status", "save_memory"]);
});

test("memory tool refuses to save for a guest session", async () => {
  const result = await executeAgentTool("save_memory", { title: "Test", content: "Test" }, { allowMemoryWrite: true });
  assert.equal(result.ok, false);
  assert.match(result.error, /accedere/i);
});

test("memory tool refuses writes without explicit user intent", async () => {
  const adminClient = { from: () => { throw new Error("must not reach database"); } };
  const result = await executeAgentTool("save_memory", { title: "Test", content: "Test" }, {
    user: { id: "00000000-0000-4000-8000-000000000001" },
    adminClient,
    allowMemoryWrite: false
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /esplicitamente/i);
});

test("persistent memory is allowed only after an explicit positive request", () => {
  assert.equal(isExplicitMemoryRequest("Ricorda questa preferenza per le prossime volte."), true);
  assert.equal(isExplicitMemoryRequest("Salva questa nota nella memoria."), true);
  assert.equal(isExplicitMemoryRequest("Non salvare questa conversazione."), false);
  assert.equal(isExplicitMemoryRequest("Parliamo di un nuovo progetto."), false);
});

test("deprecated Groq model IDs resolve to supported replacements", () => {
  assert.equal(resolveGroqModel("llama-3.1-8b-instant"), "openai/gpt-oss-20b");
  assert.equal(resolveGroqModel("llama-3.3-70b-versatile"), "openai/gpt-oss-120b");
  assert.equal(resolveGroqModel("openai/gpt-oss-20b"), "openai/gpt-oss-20b");
  assert.equal(resolveGroqModel(""), "openai/gpt-oss-20b");
});

test("delegated specialist tasks are clamped to four even when the model proposes more", () => {
  const proposed = Array.from({ length: 7 }, (_, index) => ({ specialist: "tech", task: "task " + index }));
  assert.equal(limitDelegatedTasks(proposed, 4).length, 4);
  assert.equal(limitDelegatedTasks(proposed, 2).length, 2);
  assert.deepEqual(limitDelegatedTasks(null), []);
});
