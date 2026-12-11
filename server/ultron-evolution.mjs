const MAX_CANDIDATES = 100;
const MAX_NAME = 120;
const MAX_DESCRIPTION = 2000;
const ALLOWED_KINDS = new Set(["model", "tool", "skill", "workflow", "knowledge"]);
const ALLOWED_STATES = new Set(["discovered", "review", "staged", "approved", "active", "rejected", "rolled_back"]);

function requiredText(value, max, code) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error(code);
  return value.trim();
}

function safeUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error("ULTRON_SOURCE_URL_INVALID"); }
  if (parsed.protocol !== "https:") throw new Error("ULTRON_SOURCE_URL_HTTPS_REQUIRED");
  return parsed.toString();
}

export function createEvolutionLedger(options = {}) {
  return {
    system: "ULTRON",
    version: "0.1.0",
    policyVersion: "1",
    createdAt: options.createdAt || null,
    candidates: [],
    activeCapabilities: [],
    audit: []
  };
}

export function registerEvolutionCandidate(ledger, input) {
  if (!ledger || ledger.system !== "ULTRON" || !Array.isArray(ledger.candidates)) {
    throw new Error("ULTRON_EVOLUTION_LEDGER_INVALID");
  }
  if (ledger.candidates.length >= MAX_CANDIDATES) throw new Error("ULTRON_EVOLUTION_LIMIT");
  const kind = requiredText(input?.kind, 32, "ULTRON_EVOLUTION_KIND_REQUIRED");
  if (!ALLOWED_KINDS.has(kind)) throw new Error("ULTRON_EVOLUTION_KIND_UNSUPPORTED");
  const candidate = {
    id: requiredText(input?.id, MAX_NAME, "ULTRON_EVOLUTION_ID_REQUIRED"),
    name: requiredText(input?.name, MAX_NAME, "ULTRON_EVOLUTION_NAME_REQUIRED"),
    kind,
    description: requiredText(input?.description, MAX_DESCRIPTION, "ULTRON_EVOLUTION_DESCRIPTION_REQUIRED"),
    source: safeUrl(input?.source),
    publisher: requiredText(input?.publisher, MAX_NAME, "ULTRON_EVOLUTION_PUBLISHER_REQUIRED"),
    version: requiredText(input?.version, 64, "ULTRON_EVOLUTION_VERSION_REQUIRED"),
    license: requiredText(input?.license, 120, "ULTRON_EVOLUTION_LICENSE_REQUIRED"),
    checksum: requiredText(input?.checksum, 256, "ULTRON_EVOLUTION_CHECKSUM_REQUIRED"),
    discoveredAt: input?.discoveredAt || null,
    state: "discovered",
    evaluation: null
  };
  if (ledger.candidates.some((item) => item.id === candidate.id)) throw new Error("ULTRON_EVOLUTION_DUPLICATE_ID");
  ledger.candidates.push(candidate);
  ledger.audit.push({ action: "candidate_registered", id: candidate.id, at: input?.discoveredAt || null });
  return candidate;
}

export function evaluateEvolutionCandidate(ledger, id, result) {
  const candidate = ledger?.candidates?.find((item) => item.id === id);
  if (!candidate) throw new Error("ULTRON_EVOLUTION_CANDIDATE_NOT_FOUND");
  if (candidate.state !== "discovered" && candidate.state !== "review") throw new Error("ULTRON_EVOLUTION_INVALID_TRANSITION");
  const checks = result?.checks;
  if (!checks || typeof checks !== "object" || Array.isArray(checks)) throw new Error("ULTRON_EVOLUTION_CHECKS_REQUIRED");
  const required = ["security", "compatibility", "license", "provenance", "quality"];
  const normalized = Object.fromEntries(required.map((key) => [key, checks[key] === true]));
  const passed = required.every((key) => normalized[key]);
  candidate.evaluation = {
    checks: normalized,
    passed,
    summary: requiredText(result.summary, 1000, "ULTRON_EVOLUTION_SUMMARY_REQUIRED"),
    evaluatedAt: result.evaluatedAt || null
  };
  candidate.state = passed ? "staged" : "review";
  ledger.audit.push({ action: "candidate_evaluated", id, passed, at: result.evaluatedAt || null });
  return { state: candidate.state, passed, checks: normalized };
}

export function approveEvolutionCandidate(ledger, id, approval) {
  const candidate = ledger?.candidates?.find((item) => item.id === id);
  if (!candidate) throw new Error("ULTRON_EVOLUTION_CANDIDATE_NOT_FOUND");
  if (candidate.state !== "staged" || candidate.evaluation?.passed !== true) {
    throw new Error("ULTRON_EVOLUTION_NOT_READY_FOR_APPROVAL");
  }
  if (approval?.explicit !== true) throw new Error("ULTRON_HUMAN_APPROVAL_REQUIRED");
  const approver = requiredText(approval.approver, MAX_NAME, "ULTRON_APPROVER_REQUIRED");
  candidate.state = "approved";
  ledger.audit.push({ action: "candidate_approved", id, approver, at: approval.approvedAt || null });
  return candidate;
}

export function activateEvolutionCandidate(ledger, id, options = {}) {
  const candidate = ledger?.candidates?.find((item) => item.id === id);
  if (!candidate) throw new Error("ULTRON_EVOLUTION_CANDIDATE_NOT_FOUND");
  if (candidate.state !== "approved") throw new Error("ULTRON_APPROVAL_REQUIRED_BEFORE_ACTIVATION");
  if (options.production !== true) throw new Error("ULTRON_PRODUCTION_ACTIVATION_DISABLED");
  candidate.state = "active";
  ledger.activeCapabilities.push({ id, version: candidate.version, checksum: candidate.checksum });
  ledger.audit.push({ action: "candidate_activated", id, at: options.activatedAt || null });
  return candidate;
}

export function rollbackEvolutionCandidate(ledger, id, options = {}) {
  const candidate = ledger?.candidates?.find((item) => item.id === id);
  if (!candidate || candidate.state !== "active") throw new Error("ULTRON_EVOLUTION_NOT_ACTIVE");
  ledger.activeCapabilities = ledger.activeCapabilities.filter((item) => item.id !== id);
  candidate.state = "rolled_back";
  ledger.audit.push({
    action: "candidate_rolled_back",
    id,
    reason: requiredText(options.reason, 500, "ULTRON_ROLLBACK_REASON_REQUIRED"),
    at: options.rolledBackAt || null
  });
  return candidate;
}

export function evolutionSnapshot(ledger) {
  if (!ledger || ledger.system !== "ULTRON") throw new Error("ULTRON_EVOLUTION_LEDGER_INVALID");
  return {
    system: ledger.system,
    policyVersion: ledger.policyVersion,
    discovered: ledger.candidates.filter((item) => item.state === "discovered").length,
    underReview: ledger.candidates.filter((item) => item.state === "review").length,
    staged: ledger.candidates.filter((item) => item.state === "staged").length,
    approved: ledger.candidates.filter((item) => item.state === "approved").length,
    active: ledger.activeCapabilities.map((item) => ({ ...item })),
    auditEntries: ledger.audit.length,
    policy: "Discover and evaluate automatically; require explicit human approval before production activation."
  };
}
