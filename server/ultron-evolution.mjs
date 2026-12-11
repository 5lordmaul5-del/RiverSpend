const MAX_CANDIDATES = 100;
const MAX_TEXT = 4000;
const VALID_KINDS = new Set(["model", "api", "library", "paper", "benchmark", "tool", "dataset"]);
const VALID_STATES = new Set(["discovered", "review_required", "approved_for_sandbox", "validated", "rejected", "retired"]);

function text(value, max = MAX_TEXT) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function createEvolutionLedger(options = {}) {
  return {
    system: "ULTRON",
    version: "0.1.0",
    policy: "discover-propose-verify-approve-integrate",
    createdAt: options.createdAt || null,
    candidates: []
  };
}

export function proposeEvolution(ledger, input) {
  if (!ledger || ledger.system !== "ULTRON" || !Array.isArray(ledger.candidates)) {
    throw new Error("ULTRON_EVOLUTION_LEDGER_INVALID");
  }
  if (ledger.candidates.length >= MAX_CANDIDATES) throw new Error("ULTRON_EVOLUTION_LIMIT");
  const name = text(input?.name, 160);
  const kind = text(input?.kind, 32).toLowerCase();
  const sourceUrl = text(input?.sourceUrl, 1000);
  const summary = text(input?.summary, 2000);
  const version = text(input?.version, 100);
  if (!name || !VALID_KINDS.has(kind) || !sourceUrl || !summary) {
    throw new Error("ULTRON_EVOLUTION_CANDIDATE_INVALID");
  }
  let parsed;
  try { parsed = new URL(sourceUrl); } catch { throw new Error("ULTRON_EVOLUTION_SOURCE_INVALID"); }
  if (parsed.protocol !== "https:") throw new Error("ULTRON_EVOLUTION_SOURCE_INVALID");
  if (ledger.candidates.some((item) => item.sourceUrl === sourceUrl && item.name === name && item.version === version)) {
    throw new Error("ULTRON_EVOLUTION_DUPLICATE");
  }
  const candidate = {
    id: "evo-" + (ledger.candidates.length + 1),
    name, kind, version, sourceUrl, summary,
    provenance: text(input.provenance, 1000),
    license: text(input.license, 300),
    securityReview: "pending",
    compatibilityReview: "pending",
    evaluation: "not_run",
    state: "review_required",
    integration: "not_integrated"
  };
  ledger.candidates.push(candidate);
  return { ...candidate };
}

export function reviewEvolutionCandidate(ledger, id, review = {}) {
  const candidate = ledger?.candidates?.find((item) => item.id === id);
  if (!candidate) throw new Error("ULTRON_EVOLUTION_CANDIDATE_NOT_FOUND");
  candidate.provenance = text(review.provenance, 1000) || candidate.provenance;
  candidate.license = text(review.license, 300) || candidate.license;
  candidate.securityReview = review.securityPassed === true ? "passed" : "failed";
  candidate.compatibilityReview = review.compatibilityPassed === true ? "passed" : "failed";
  candidate.state = candidate.securityReview === "passed" &&
    candidate.compatibilityReview === "passed" && candidate.provenance && candidate.license
    ? "approved_for_sandbox" : "review_required";
  return { ...candidate };
}

export function recordEvolutionEvaluation(ledger, id, result = {}) {
  const candidate = ledger?.candidates?.find((item) => item.id === id);
  if (!candidate) throw new Error("ULTRON_EVOLUTION_CANDIDATE_NOT_FOUND");
  if (candidate.state !== "approved_for_sandbox") throw new Error("ULTRON_EVOLUTION_REVIEW_REQUIRED");
  const passed = result.passed === true && result.testsPassed === true &&
    result.regressionFree === true && result.rollbackReady === true;
  candidate.evaluation = passed ? "passed" : "failed";
  candidate.state = passed ? "validated" : "review_required";
  candidate.evaluationNotes = text(result.notes, 1000);
  candidate.integration = "not_integrated";
  return { ...candidate };
}

export function authorizeEvolutionIntegration(ledger, id, approval = {}) {
  const candidate = ledger?.candidates?.find((item) => item.id === id);
  if (!candidate) throw new Error("ULTRON_EVOLUTION_CANDIDATE_NOT_FOUND");
  if (candidate.state !== "validated" || candidate.evaluation !== "passed") {
    throw new Error("ULTRON_EVOLUTION_NOT_VALIDATED");
  }
  if (approval.humanApproved !== true || approval.target !== "isolated-staging") {
    throw new Error("ULTRON_HUMAN_APPROVAL_REQUIRED");
  }
  candidate.integration = "authorized_for_isolated_staging";
  return { ...candidate };
}

export function getEvolutionSnapshot(ledger) {
  if (!ledger || ledger.system !== "ULTRON" || !Array.isArray(ledger.candidates)) {
    throw new Error("ULTRON_EVOLUTION_LEDGER_INVALID");
  }
  return {
    system: ledger.system,
    policy: ledger.policy,
    total: ledger.candidates.length,
    byState: Object.fromEntries([...VALID_STATES].map((state) => [
      state, ledger.candidates.filter((item) => item.state === state).length
    ])),
    candidates: ledger.candidates.map((item) => ({ ...item }))
  };
}
