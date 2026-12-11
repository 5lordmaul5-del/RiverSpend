import assert from "node:assert/strict";
import {
  createEvolutionLedger,
  registerEvolutionCandidate,
  evaluateEvolutionCandidate,
  approveEvolutionCandidate,
  activateEvolutionCandidate,
  rollbackEvolutionCandidate,
  evolutionSnapshot
} from "../../../server/ultron-evolution.mjs";

const ledger = createEvolutionLedger();
const candidate = registerEvolutionCandidate(ledger, {
  id: "demo-skill-v1",
  name: "Demo research skill",
  kind: "skill",
  description: "A test-only capability candidate.",
  source: "https://example.org/skill",
  publisher: "Example Lab",
  version: "1.0.0",
  license: "MIT",
  checksum: "sha256:demo",
  discoveredAt: "2026-12-11T00:00:00Z"
});
assert.equal(candidate.state, "discovered");
assert.throws(() => activateEvolutionCandidate(ledger, candidate.id, { production: true }), /APPROVAL_REQUIRED/);

const evaluation = evaluateEvolutionCandidate(ledger, candidate.id, {
  checks: { security: true, compatibility: true, license: true, provenance: true, quality: true },
  summary: "All isolated test checks passed.",
  evaluatedAt: "2026-12-11T00:01:00Z"
});
assert.equal(evaluation.state, "staged");
assert.throws(() => approveEvolutionCandidate(ledger, candidate.id, { explicit: false, approver: "operator" }), /HUMAN_APPROVAL_REQUIRED/);
approveEvolutionCandidate(ledger, candidate.id, { explicit: true, approver: "authorized-operator" });
assert.throws(() => activateEvolutionCandidate(ledger, candidate.id), /PRODUCTION_ACTIVATION_DISABLED/);
activateEvolutionCandidate(ledger, candidate.id, { production: true });
assert.equal(evolutionSnapshot(ledger).active.length, 1);
rollbackEvolutionCandidate(ledger, candidate.id, { reason: "Test rollback" });
assert.equal(evolutionSnapshot(ledger).active.length, 0);
assert.equal(candidate.state, "rolled_back");

assert.throws(() => registerEvolutionCandidate(ledger, {
  id: "bad-url", name: "Bad", kind: "tool", description: "bad",
  source: "http://example.org", publisher: "x", version: "1",
  license: "MIT", checksum: "x"
}), /HTTPS_REQUIRED/);
assert.throws(() => registerEvolutionCandidate(ledger, {
  id: "unknown", name: "Unknown", kind: "unknown", description: "bad",
  publisher: "x", version: "1", license: "MIT", checksum: "x"
}), /KIND_UNSUPPORTED/);

console.log("ULTRON discovery and provenance registry: PASS");
console.log("Evaluation gate and explicit human approval: PASS");
console.log("Production activation gate and rollback: PASS");
