import assert from "node:assert/strict";
import {
  createEvolutionLedger, proposeEvolution, reviewEvolutionCandidate,
  recordEvolutionEvaluation, authorizeEvolutionIntegration, getEvolutionSnapshot
} from "../../../server/ultron-evolution.mjs";

const ledger = createEvolutionLedger();
const candidate = proposeEvolution(ledger, {
  name: "Example open model", kind: "model", version: "1.0",
  sourceUrl: "https://example.org/model",
  summary: "Candidate discovered in a public catalogue."
});
assert.equal(candidate.state, "review_required");
assert.throws(() => recordEvolutionEvaluation(ledger, candidate.id, { passed: true }), /REVIEW_REQUIRED/);
assert.throws(() => authorizeEvolutionIntegration(ledger, candidate.id, { humanApproved: true, target: "isolated-staging" }), /NOT_VALIDATED/);

const reviewed = reviewEvolutionCandidate(ledger, candidate.id, {
  provenance: "Publisher release page checked",
  license: "Apache-2.0",
  securityPassed: true,
  compatibilityPassed: true
});
assert.equal(reviewed.state, "approved_for_sandbox");

const validated = recordEvolutionEvaluation(ledger, candidate.id, {
  passed: true, testsPassed: true, regressionFree: true, rollbackReady: true,
  notes: "Mock evaluation passed."
});
assert.equal(validated.state, "validated");
assert.throws(() => authorizeEvolutionIntegration(ledger, candidate.id, {
  humanApproved: false, target: "isolated-staging"
}), /HUMAN_APPROVAL_REQUIRED/);
const authorized = authorizeEvolutionIntegration(ledger, candidate.id, {
  humanApproved: true, target: "isolated-staging"
});
assert.equal(authorized.integration, "authorized_for_isolated_staging");

assert.throws(() => proposeEvolution(ledger, {
  name: "Unsafe URL", kind: "tool", sourceUrl: "http://example.org",
  summary: "Must reject insecure source"
}), /SOURCE_INVALID/);
assert.throws(() => proposeEvolution(ledger, {
  name: "Bad type", kind: "unknown", sourceUrl: "https://example.org",
  summary: "Must reject unsupported kind"
}), /CANDIDATE_INVALID/);
assert.equal(getEvolutionSnapshot(ledger).byState.validated, 1);
console.log("ULTRON evolution provenance, licensing and review gates: PASS");
console.log("Sandbox evaluation and regression/rollback gates: PASS");
console.log("Explicit human authorization gate: PASS");
