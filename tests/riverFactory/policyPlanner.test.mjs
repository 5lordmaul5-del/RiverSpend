import test from "node:test";
import assert from "node:assert/strict";
import { classifyAction, authorizeAction, evaluateTaskPolicy } from "../../lib/riverFactory/policy.mjs";
import { assignTask, planTask, planBatch } from "../../lib/riverFactory/planner.mjs";

test("policy blocks guarded actions unless explicitly approved", () => {
  assert.equal(classifyAction("deploy"), "approval_required");
  assert.equal(authorizeAction("deploy"), false);
  assert.equal(authorizeAction("deploy", true), true);
});

test("safe task is ready and auto-assigned", () => {
  const p = planTask({ id: "a", title: "write tests for feature" });
  assert.equal(p.status, "ready");
  assert.equal(p.assignedTeam, "qa");
});

test("guarded task waits for approval", () => {
  const p = planTask({ id: "b", title: "deploy release", actions: ["deploy"] });
  assert.equal(p.status, "awaiting_approval");
  assert.deepEqual(p.policy.approvalRequired, ["deploy", "deploy release"]);
});

test("assigner routes security work to fortress", () => {
  assert.equal(assignTask({ title: "security audit" }).id, "fortress");
});

test("batch rejects duplicate IDs", () => {
  assert.throws(() => planBatch([{ id: "a", title: "one" }, { id: "a", title: "two" }]));
});

test("empty action list is safe", () => {
  assert.equal(evaluateTaskPolicy({ actions: [] }).allowed, true);
});

test("guarded phrase variants and task text require approval", () => {
  for (const phrase of ["deploy production", "deployment to prod", "merge pull request", "write production_data", "use credentials", "spend money", "external_cutover", "edit main branch", "modify live data"]) {
    assert.equal(classifyAction(phrase), "approval_required", phrase);
    assert.equal(authorizeAction(phrase), false, phrase);
  }
  for (const title of ["deploy release", "merge into main branch", "modify real data"]) {
    assert.equal(evaluateTaskPolicy({ id: "x", title }).allowed, false, title);
  }
});

test("malformed action entries fail closed", () => {
  assert.equal(evaluateTaskPolicy({ id: "x", title: "safe task", actions: [null, 4] }).allowed, false);
  assert.equal(classifyAction(""), "approval_required");
});

test("destructive and publication actions require approval", () => {
  for (const phrase of ["delete production data", "drop table", "erase records", "force push", "overwrite database", "publish release", "change branch protection", "rotate credentials"]) {
    assert.equal(classifyAction(phrase), "approval_required", phrase);
  }
});

test("medium or higher and unknown task risk fail closed", () => {
  for (const risk of ["medium", "high", "critical", "unknown", 4]) {
    assert.equal(evaluateTaskPolicy({ id: "risk", title: "safe task", risk }).allowed, false, String(risk));
  }
  assert.equal(evaluateTaskPolicy({ id: "risk", title: "safe task", risk: "low" }).allowed, true);
});

test("task instructions, command, and acceptance criteria cannot hide guarded actions", () => {
  for (const task of [
    { id: "task-field", title: "safe task", task: "deploy production release" },
    { id: "command-field", title: "safe task", command: "git merge main" },
    { id: "criteria-field", title: "safe task", acceptanceCriteria: ["publish release"] }
  ]) {
    assert.equal(evaluateTaskPolicy(task).allowed, false, task.id);
    assert.ok(evaluateTaskPolicy(task).approvalRequired.length > 0, task.id);
  }
});
