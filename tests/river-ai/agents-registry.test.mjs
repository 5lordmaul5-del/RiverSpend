import test from "node:test";
import assert from "node:assert/strict";
import { AGENTS_REGISTRY, AGENT_SQUADS } from "../../lib/riverSSAI/agentsRegistry.mjs";
import { selectTeam } from "../../lib/riverSSAI/router.mjs";

test("RiverSSAI registry contains Nova and 89 registered specialists", () => {
  assert.equal(Object.keys(AGENTS_REGISTRY).length, 90);
  assert.ok(AGENTS_REGISTRY.nova);
  assert.equal(Object.keys(AGENTS_REGISTRY).filter((key) => key !== "nova").length, 89);
});

test("the 90 roles are assigned exactly once across ten squads", () => {
  assert.equal(Object.keys(AGENT_SQUADS).length, 10);
  const assigned = Object.values(AGENT_SQUADS).flat();
  assert.equal(assigned.length, 90);
  assert.equal(new Set(assigned).size, 90);
  assert.deepEqual([...assigned].sort(), Object.keys(AGENTS_REGISTRY).sort());
});

test("a full team request can select all 89 specialists without duplicates", () => {
  const selected = selectTeam(89, "analisi generale del progetto RiverSpend");
  assert.equal(selected.length, 89);
  assert.equal(new Set(selected).size, 89);
  assert.ok(!selected.includes("nova"));
  assert.ok(selected.every((key) => Boolean(AGENTS_REGISTRY[key])));
});

test("small team requests remain bounded to the requested size", () => {
  const selected = selectTeam(2, "bug codice API e test");
  assert.equal(selected.length, 2);
  assert.equal(new Set(selected).size, 2);
  assert.ok(selected.every((key) => Boolean(AGENTS_REGISTRY[key])));
});

test("unclassified small requests fall back to Nova instead of arbitrary specialists", () => {
  assert.deepEqual(selectTeam(4, "richiesta senza parole chiave specifiche"), ["general_assistant"]);
});
