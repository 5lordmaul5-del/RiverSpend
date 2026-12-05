import test from "node:test";
import assert from "node:assert/strict";
import { RIVER_FACTORY_TEAMS, getTeam } from "../../lib/riverFactory/teamRegistry.mjs";
import { createWorkItem, transitionWorkItem } from "../../lib/riverFactory/workLedger.mjs";
import { runWorkCycle } from "../../lib/riverFactory/commander.mjs";

test("registry contains seven specialized teams", () => {
  assert.equal(RIVER_FACTORY_TEAMS.length, 7);
  assert.ok(getTeam("qa"));
});

test("ledger validates transitions", () => {
  const item = createWorkItem({ id: "x", title: "task" });
  assert.equal(transitionWorkItem(item, "planned").status, "planned");
  assert.throws(() => transitionWorkItem(item, "completed"));
});

test("commander blocks safely if adapters absent", async () => {
  const item = createWorkItem({ id: "x", title: "task" });
  const result = await runWorkCycle(item);
  assert.equal(result.reason, "executor_missing");
  assert.equal(result.item.status, "blocked");
});

test("commander completes when injected execution and verification pass", async () => {
  const item = createWorkItem({ id: "x", title: "task" });
  const result = await runWorkCycle(item, { execute: async () => ({ ok: true }), verify: async () => ({ passed: true }), maxAttempts: 2 });
  assert.equal(result.item.status, "completed");
});

test("commander retries a failed verification within attempt limit", async () => {
  const item = createWorkItem({ id: "x", title: "task" });
  let n = 0;
  const result = await runWorkCycle(item, { execute: async () => ({ n: ++n }), verify: async () => ({ passed: n === 2 }), maxAttempts: 2 });
  assert.equal(result.item.status, "completed");
  assert.equal(n, 2);
});

test("commander blocks guarded task text before invoking executor", async () => {
  let calls = 0;
  const item = createWorkItem({ id: "guarded", title: "safe task", task: "deploy production release" });
  const result = await runWorkCycle(item, { execute: async () => { calls++; return { ok: true }; }, verify: async () => ({ passed: true }) });
  assert.equal(result.reason, "approval_required");
  assert.equal(result.item.status, "blocked");
  assert.equal(calls, 0);
});

test("commander blocks guarded structured actions before invoking executor", async () => {
  let calls = 0;
  const item = createWorkItem({ id: "guarded-action", title: "safe task", actions: ["merge into main branch"] });
  const result = await runWorkCycle(item, { execute: async () => { calls++; return { ok: true }; }, verify: async () => ({ passed: true }) });
  assert.equal(result.reason, "approval_required");
  assert.equal(result.item.status, "blocked");
  assert.equal(calls, 0);
});
