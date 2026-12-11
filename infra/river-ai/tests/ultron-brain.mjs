import assert from "node:assert/strict";
import {
  createUltronMind,
  addUltronContribution,
  evaluateUltronMind,
  buildUltronSynthesisPrompt
} from "../../../server/ultron-brain.mjs";

const mind = createUltronMind("Valuta il piano tecnico", { createdAt: "test-time" });
assert.equal(mind.mind, "ULTRON");
assert.equal(mind.orchestrator, "RiverStein");
assert.equal(mind.memoryPolicy, "request-scoped");
assert.equal(mind.state, "awaiting_contributions");

addUltronContribution(mind, {
  provider: "anthropic", model: "claude-test", agent: "tech",
  role: "analisi tecnica", content: "La soluzione richiede test automatici."
});
addUltronContribution(mind, {
  provider: "gemini", model: "gemini-test", agent: "quality",
  role: "revisione qualità", content: "La soluzione richiede test automatici."
});
addUltronContribution(mind, {
  provider: "groq", model: "llama-test", agent: "control",
  role: "revisione sicurezza", content: "Prima del rilascio serve un audit di sicurezza."
});

const evaluation = evaluateUltronMind(mind);
assert.equal(evaluation.contributionCount, 3);
assert.equal(evaluation.providerCount, 3);
assert.equal(evaluation.agreements.length, 1);
assert.deepEqual(evaluation.agreements[0].providers, ["anthropic", "gemini"]);
assert.equal(evaluation.hasDisagreement, true);
assert.match(evaluation.consensusMeaning, /not proof of truth/i);

const prompt = buildUltronSynthesisPrompt(mind);
assert.match(prompt, /Sei ULTRON/);
assert.match(prompt, /mai come prova/);
assert.match(prompt, /audit di sicurezza/);

assert.throws(() => createUltronMind(""), /ULTRON_TASK_REQUIRED/);
assert.throws(() => addUltronContribution(mind, { provider: "x" }), /ULTRON_CONTRIBUTION_INVALID/);
assert.throws(() => buildUltronSynthesisPrompt(createUltronMind("Task")), /ULTRON_NO_CONTRIBUTIONS/);

const single = createUltronMind("Controllo");
addUltronContribution(single, {
  provider: "groq", model: "llama", agent: "research", content: "Serve una verifica."
});
assert.equal(evaluateUltronMind(single).agreements.length, 0);
assert.equal(evaluateUltronMind(single).missingPerspectives.length, 1);

console.log("ULTRON shared mind and contribution ledger: PASS");
console.log("Independent-provider corroboration: PASS");
console.log("Disagreement and uncertainty reporting: PASS");
console.log("Consensus is never treated as proof: PASS");
