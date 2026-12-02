// RC-17: job lifecycle and tamper-evident audit records committed in one state transaction.
// Actor labels are not authenticated here; OIDC/RBAC integration remains a separate gate.
import { transactState, readState } from "./rc11-state.mjs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { exactDataObject } from "./engine.mjs";
const STATES = ["pending", "approved", "rejected", "prepared", "running", "completed", "failed", "cancelled"];
const transitions = {
  pending: new Set(["rejected", "cancelled"]),
  approved: new Set(["prepared", "cancelled"]),
  rejected: new Set(), prepared: new Set(["running", "cancelled", "failed"]),
  running: new Set(["completed", "failed"]), completed: new Set(),
  failed: new Set(["prepared"]), cancelled: new Set()
};
const safeId = /^[A-Za-z0-9_-]{1,64}$/;
const HASH = /^[a-f0-9]{64}$/i;
const MAX_LIFECYCLE_JOBS = 5000;
const MAX_AUDIT_RECORDS = 10000;
const MAX_LIFECYCLE_APPROVALS = 10000;
const MAX_LIFECYCLE_EVENTS = 10000;
const APPROVAL_ROLES = new Set(["owner", "admin", "operator"]);
const ALL_ROLES = new Set(["owner", "admin", "operator", "auditor", "viewer"]);
function validActorRef(value) { return typeof value === "string" && /^[a-f0-9]{64}$/.test(value); }
function normalizedApprovalRoles(value) {
  try {
    if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || Object.getOwnPropertySymbols(value).length) return null;
    const keys = Reflect.ownKeys(value);
    if (value.length < 1 || value.length > 5 || keys.length !== value.length + 1 || !keys.includes("length")) return null;
    const roles = [];
    for (let i = 0; i < value.length; i++) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value") || typeof descriptor.value !== "string" || !ALL_ROLES.has(descriptor.value)) return null;
      roles.push(descriptor.value);
    }
    const sorted = [...new Set(roles)].sort();
    if (sorted.length !== roles.length || JSON.stringify(sorted) !== JSON.stringify(roles) || !sorted.some(role => APPROVAL_ROLES.has(role))) return null;
    return sorted;
  } catch { return null; }
}
function snapshotApprovalBinding(input) {
  const binding = exactDataObject(input, ["jobId", "projectId", "profile", "target", "commit", "digest"]);
  if (!binding || !safeId.test(String(binding.jobId ?? "")) || binding.projectId !== "riverspend" ||
      !["node-static", "node-tests"].includes(binding.profile) || binding.target !== "staging" ||
      typeof binding.commit !== "string" || !/^[a-f0-9]{40}$/i.test(binding.commit) ||
      typeof binding.digest !== "string" || !HASH.test(binding.digest)) return null;
  return binding;
}
function ensureLifecycleJobs(state) { if (state.lifecycleJobs === undefined) state.lifecycleJobs = []; else if (!Array.isArray(state.lifecycleJobs)) throw new Error('lifecycle_jobs_schema_invalid'); return state.lifecycleJobs; }
function ensureAuditRecords(state) { if (state.auditRecords === undefined) state.auditRecords = []; else if (!Array.isArray(state.auditRecords)) throw new Error('audit_records_schema_invalid'); return state.auditRecords; }
const sensitive = /password|secret|token|authorization|cookie|private.?key|credential|api.?key/i;
function redact(value, depth = 0) {
  if (depth > 8) throw new Error("plan_redaction_depth_exceeded");
  if (Array.isArray(value)) {
    if (value.length > 100 || Object.getOwnPropertySymbols(value).length) throw new Error("plan_redaction_array_capacity_exceeded");
    const keys = Object.keys(value);
    if (keys.length !== value.length || keys.some((key, index) => key !== String(index))) throw new Error("plan_redaction_array_invalid");
    for (let index = 0; index < value.length; index++) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value")) throw new Error("plan_redaction_property_invalid");
    }
    return value.map(v => redact(v, depth + 1));
  }
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) throw new Error("plan_redaction_object_invalid");
    const keys = Reflect.ownKeys(value);
    if (keys.length > 100 || keys.some(key => typeof key !== "string")) throw new Error("plan_redaction_object_capacity_exceeded");
    const out = Object.create(null);
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value")) throw new Error("plan_redaction_property_invalid");
      out[key] = sensitive.test(key) ? "[redacted]" : redact(descriptor.value, depth + 1);
    }
    return out;
  }
  if (typeof value === "string") {
    if (value.length > 4000) throw new Error("plan_redaction_string_limit_exceeded");
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("plan_redaction_number_invalid");
    return value;
  }
  if (typeof value === "boolean" || value === null) return value;
  throw new Error("plan_redaction_value_invalid");
}
function digestPayload(payload) { return createHash("sha256").update(JSON.stringify(payload)).digest("hex"); }
export function digestLifecyclePlan(plan) { return digestPayload(redact(plan)); }
function leaseDetailsFromAudit(details, at) {
  const atMs = Date.parse(at);
  if (!details || !safeId.test(String(details.runnerId ?? "")) ||
      typeof details.leaseId !== "string" || !/^[a-f0-9]{32}$/.test(details.leaseId) ||
      typeof details.leaseProofHash !== "string" || !HASH.test(details.leaseProofHash) ||
      !Number.isSafeInteger(details.leaseExpiresAt) || !Number.isFinite(atMs) || details.leaseExpiresAt <= atMs) return null;
  return { runnerId: details.runnerId, leaseId: details.leaseId,
    tokenHash: details.leaseProofHash, expiresAt: details.leaseExpiresAt };
}
function sameLease(left, right) {
  return Boolean(left && right && left.runnerId === right.runnerId && left.leaseId === right.leaseId &&
    left.tokenHash === right.tokenHash && left.expiresAt === right.expiresAt);
}
export function verifyAtomicAudit(records) {
  if (!Array.isArray(records)) return { valid: false, reason: "ledger_not_array" };
  let previous = "GENESIS", pendingApprovalTransition = null;
  const states = new Map(), digests = new Map(), approvals = new Map(), leases = new Map();
  for (let i = 0; i < records.length; i++) {
    const r = records[i], d = r?.details;
    if (!r || r.sequence !== i + 1 || typeof r.at !== "string" || !Number.isFinite(Date.parse(r.at)) || !d || typeof d !== "object" || Array.isArray(d) || r.previousHash !== previous) return { valid: false, reason: "record_schema_invalid" };
    if (pendingApprovalTransition && r.event !== "job_transition") return { valid: false, reason: "approval_transition_not_adjacent" };
    if (r.event === "job_transition") {
      if (!safeId.test(String(d.jobId ?? "")) || !STATES.includes(d.to) || (d.from !== null && !STATES.includes(d.from)) || typeof d.actor !== "string" || !d.actor.trim() || typeof d.note !== "string") return { valid: false, reason: "transition_details_invalid" };
      if (d.from === null) {
        if (d.to !== "pending" || states.has(d.jobId) || !HASH.test(String(d.digest ?? ""))) return { valid: false, reason: "creation_record_invalid" };
        states.set(d.jobId, "pending"); digests.set(d.jobId, String(d.digest).toLowerCase());
      } else {
        const approvalTransition = pendingApprovalTransition && pendingApprovalTransition.jobId === d.jobId && pendingApprovalTransition.consumer === d.actor && d.from === "pending" && d.to === "approved" && d.note === "approval_consumed";
        const leaseAcquired = d.from === "approved" && d.to === "prepared" && d.note === "runner_lease_acquired";
        const leaseStarted = d.from === "prepared" && d.to === "running" && d.note === "runner_execution_started";
        const leaseFinished = d.from === "running" && (d.to === "completed" || d.to === "failed") && d.note === "runner_execution_" + d.to && ((d.to === "completed" && HASH.test(String(d.resultDigest ?? ""))) || (d.to === "failed" && (d.resultDigest === null || HASH.test(String(d.resultDigest)))));
        if (states.get(d.jobId) !== d.from || (!transitions[d.from]?.has(d.to) && !approvalTransition)) return { valid: false, reason: "transition_sequence_invalid" };
        if (d.digest !== undefined && String(d.digest).toLowerCase() !== digests.get(d.jobId)) return { valid: false, reason: "transition_digest_mismatch" };
        if (leaseAcquired) {
          const next = leaseDetailsFromAudit(d, r.at);
          if (!next || d.actor !== "runner:" + next.runnerId || leases.has(d.jobId)) return { valid: false, reason: "runner_lease_audit_invalid" };
          leases.set(d.jobId, { ...next, status: "prepared" });
        } else if (leaseStarted) {
          const current = leases.get(d.jobId), next = leaseDetailsFromAudit(d, r.at);
          if (!current || current.status !== "prepared" || !sameLease(current, next) || d.actor !== "runner:" + current.runnerId) return { valid: false, reason: "runner_lease_audit_invalid" };
          leases.set(d.jobId, { ...current, status: "running" });
        } else if (leaseFinished) {
          const current = leases.get(d.jobId), next = leaseDetailsFromAudit(d, r.at);
          if (!current || current.status !== "running" || !sameLease(current, next) || d.actor !== "runner:" + current.runnerId) return { valid: false, reason: "runner_lease_audit_invalid" };
          leases.set(d.jobId, { ...current, status: d.to });
        } else if (d.to === "prepared" || d.to === "running" || d.from === "prepared" || d.from === "running") {
          return { valid: false, reason: "runner_lease_required" };
        }
        states.set(d.jobId, d.to);
      }
      if (pendingApprovalTransition) {
        const expected = pendingApprovalTransition;
        if (d.jobId !== expected.jobId || d.from !== "pending" || d.to !== "approved" || d.actor !== expected.consumer || d.note !== "approval_consumed") return { valid: false, reason: "approval_transition_mismatch" };
        pendingApprovalTransition = null;
      }
    } else if (r.event === "approval_issued") {
      const approverRoles = normalizedApprovalRoles(d.approverRoles);
      if (!HASH.test(String(d.approvalId ?? "")) || !safeId.test(String(d.jobId ?? "")) || !HASH.test(String(d.digest ?? "")) || !validActorRef(d.approver) || !approverRoles || !Number.isSafeInteger(d.expiresAt) || d.expiresAt <= Date.parse(r.at) || states.get(d.jobId) !== "pending" || digests.get(d.jobId) !== String(d.digest).toLowerCase() || approvals.has(d.approvalId)) return { valid: false, reason: "approval_issue_invalid" };
      approvals.set(d.approvalId, { jobId: d.jobId, digest: String(d.digest).toLowerCase(), approver: d.approver, approverRoles, expiresAt: d.expiresAt, used: false });
    } else if (r.event === "approval_consumed") {
      const approval = approvals.get(d.approvalId), consumerRoles = normalizedApprovalRoles(d.consumerRoles);
      if (!HASH.test(String(d.approvalId ?? "")) || !safeId.test(String(d.jobId ?? "")) || !HASH.test(String(d.digest ?? "")) || !validActorRef(d.consumer) || !consumerRoles || !approval || approval.used || approval.jobId !== d.jobId || approval.digest !== String(d.digest).toLowerCase() || approval.expiresAt <= Date.parse(r.at) || approval.approver === d.consumer || states.get(d.jobId) !== "pending" || digests.get(d.jobId) !== String(d.digest).toLowerCase()) return { valid: false, reason: "approval_consume_invalid" };
      approval.used = true;
      pendingApprovalTransition = { jobId: d.jobId, consumer: d.consumer };
    } else if (r.event === "runner_lease_renewed") {
      const current = leases.get(d.jobId), next = leaseDetailsFromAudit(d, r.at);
      if (!safeId.test(String(d.jobId ?? "")) || !HASH.test(String(d.digest ?? "")) ||
          String(d.digest).toLowerCase() !== digests.get(d.jobId) || states.get(d.jobId) !== "running" ||
          !current || current.status !== "running" || !next ||
          next.runnerId !== current.runnerId || next.leaseId !== current.leaseId ||
          next.tokenHash !== current.tokenHash || d.previousExpiresAt !== current.expiresAt ||
          next.expiresAt <= current.expiresAt || d.actor !== "runner:" + current.runnerId) {
        return { valid: false, reason: "runner_lease_renewal_invalid" };
      }
      leases.set(d.jobId, { ...next, status: "running" });
    } else if (r.event === "runner_lease_reclaimed") {
      const current = leases.get(d.jobId), next = leaseDetailsFromAudit(d, r.at);
      if (!safeId.test(String(d.jobId ?? "")) || !HASH.test(String(d.digest ?? "")) ||
          String(d.digest).toLowerCase() !== digests.get(d.jobId) || states.get(d.jobId) !== "prepared" ||
          !current || current.status !== "prepared" || current.expiresAt > Date.parse(r.at) ||
          d.previousLeaseId !== current.leaseId || !next || d.actor !== "runner:" + next.runnerId) {
        return { valid: false, reason: "runner_lease_reclaim_invalid" };
      }
      leases.set(d.jobId, { ...next, status: "prepared" });
    } else return { valid: false, reason: "event_type_invalid" };
    const { hash, ...payload } = r;
    if (typeof hash !== "string" || digestPayload(payload) !== hash) return { valid: false, reason: "record_hash_mismatch" };
    previous = hash;
  }
  if (pendingApprovalTransition) return { valid: false, reason: "approval_transition_missing" };
  return { valid: true, count: records.length, states: Object.fromEntries(states), digests: Object.fromEntries(digests), approvals: Object.fromEntries(approvals), leases: Object.fromEntries(leases) };
}
function appendAtomicAuditBatch(state, detailsList) {
  const records = ensureAuditRecords(state);
  if (records.length + detailsList.length > MAX_AUDIT_RECORDS) throw new Error('audit_capacity_exceeded');
  const checked = verifyAtomicAudit(records);
  if (!checked.valid) throw new Error("audit_integrity_failure");
  for (const details of detailsList) {
    const payload = { sequence: records.length + 1, event: details.event, details: redact(details.details), at: new Date().toISOString(), previousHash: records.at(-1)?.hash || "GENESIS" };
    const record = { ...payload, hash: digestPayload(payload) };
    records.push(record);
  }
  if (!verifyAtomicAudit(records).valid) throw new Error("audit_integrity_failure");
  return detailsList.map((_, i) => records[records.length - detailsList.length + i]);
}
function appendAtomicAudit(state, details) { return appendAtomicAuditBatch(state, [{ event: "job_transition", details }])[0]; }
export async function createLifecycleJobAtomic(file, { jobId, digest, plan, actor = "system" } = {}) {
  if (!safeId.test(jobId ?? "") || !plan || typeof plan !== "object" || Array.isArray(plan) || typeof actor !== "string" || !actor.trim() || actor.length > 100) throw new Error("invalid_job");
  // The digest is derived from the exact bounded, redacted plan that is persisted.
  const safePlan = redact(plan);
  const computedDigest = digestPayload(safePlan);
  if (digest !== undefined && (!HASH.test(String(digest)) || String(digest).toLowerCase() !== computedDigest)) throw new Error("plan_digest_mismatch");
  return transactState(file, state => {
    const jobs = ensureLifecycleJobs(state); ensureAuditRecords(state);
    if (jobs.some(j => j.id === jobId)) throw new Error("job_exists");
    if (jobs.length >= MAX_LIFECYCLE_JOBS) throw new Error("lifecycle_job_capacity_exceeded");
    const at = new Date().toISOString();
    const job = { id: jobId, digest: computedDigest, plan: safePlan, state: "pending", createdAt: at, updatedAt: at };
    jobs.push(job);
    appendAtomicAudit(state, { jobId, from: null, to: "pending", actor, note: "created", digest: job.digest });
    return job;
  });
}
export async function transitionLifecycleJobAtomic(file, { jobId, to, actor = "system", note = "" } = {}) {
  if (!safeId.test(jobId ?? "") || !STATES.includes(to) || typeof actor !== "string" || !actor.trim() || actor.length > 100 || typeof note !== "string" || note.length > 500) throw new Error("invalid_transition_input");
  return transactState(file, state => {
    const jobs = ensureLifecycleJobs(state); ensureAuditRecords(state);
    const job = jobs.find(j => j.id === jobId);
    if (!job) throw new Error("job_not_found");
    if (to === "approved") throw new Error("approval_required");
    if (to === "prepared" || to === "running" || job.state === "prepared" || job.state === "running") throw new Error("runner_lease_required");
    if (!STATES.includes(job.state) || !transitions[job.state]?.has(to)) throw new Error("transition_not_allowed");
    const from = job.state, at = new Date().toISOString();
    job.state = to; job.updatedAt = at;
    appendAtomicAudit(state, { jobId, from, to, actor, note });
    return job;
  });
}

export async function claimApprovedLifecycleJobAtomic(file, input) {
  const request = exactDataObject(input, ["jobId", "digest", "runnerId", "leaseTtlMs"]);
  if (!request || !safeId.test(String(request.jobId ?? "")) || !HASH.test(String(request.digest ?? "")) ||
      !safeId.test(String(request.runnerId ?? "")) || !Number.isSafeInteger(request.leaseTtlMs) ||
      request.leaseTtlMs < 1000 || request.leaseTtlMs > 300000) {
    throw new Error("invalid_worker_lease_request");
  }
  const digest = String(request.digest).toLowerCase();
  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const leaseId = tokenHash.slice(0, 32);
  return transactState(file, state => {
    const jobs = ensureLifecycleJobs(state);
    const audit = verifyAtomicAudit(ensureAuditRecords(state));
    if (!audit.valid) throw new Error("audit_integrity_failure");
    const job = jobs.find(item => item.id === request.jobId);
    if (!job) throw new Error("job_not_found");
    if (String(job.digest).toLowerCase() !== digest || audit.digests[job.id] !== digest ||
        audit.states[job.id] !== job.state) throw new Error("worker_job_digest_or_audit_mismatch");
    let safePlan;
    try { safePlan = redact(job.plan); } catch { throw new Error("worker_plan_not_allowlisted"); }
    const plan = exactDataObject(safePlan, ["projectId", "repository", "branch", "commit", "target", "status", "profile"]);
    if (!plan || JSON.stringify(safePlan) !== JSON.stringify(job.plan) || digestPayload(safePlan) !== digest ||
        plan.projectId !== "riverspend" || plan.repository !== "5lordmaul5-del/RiverSpend" ||
        plan.branch !== "main" || !/^[a-f0-9]{40}$/.test(String(plan.commit ?? "")) ||
        plan.target !== "staging" || plan.status !== "planned_not_queued" ||
        !["node-static", "node-tests"].includes(plan.profile)) throw new Error("worker_plan_not_allowlisted");

    const now = Date.now();
    const expiresAt = now + request.leaseTtlMs;
    const lease = { runnerId: request.runnerId, leaseId, tokenHash, expiresAt, status: "prepared" };
    if (job.state === "approved") {
      if (job.executionLease !== undefined || audit.leases[job.id] !== undefined) throw new Error("worker_lease_state_mismatch");
      job.state = "prepared";
      job.executionLease = lease;
      job.updatedAt = new Date(now).toISOString();
      appendAtomicAudit(state, { jobId: job.id, from: "approved", to: "prepared", actor: "runner:" + request.runnerId,
        note: "runner_lease_acquired", digest, runnerId: request.runnerId, leaseId, leaseProofHash: tokenHash, leaseExpiresAt: expiresAt });
    } else if (job.state === "prepared") {
      const current = audit.leases[job.id], stored = job.executionLease;
      if (!current || current.status !== "prepared" || !stored || stored.runnerId !== current.runnerId ||
          stored.leaseId !== current.leaseId || stored.tokenHash !== current.tokenHash ||
          stored.expiresAt !== current.expiresAt || stored.status !== current.status) throw new Error("worker_lease_state_mismatch");
      if (current.expiresAt > now) throw new Error("worker_lease_active");
      job.executionLease = lease;
      job.updatedAt = new Date(now).toISOString();
      appendAtomicAuditBatch(state, [{ event: "runner_lease_reclaimed", details: {
        jobId: job.id, digest, actor: "runner:" + request.runnerId, runnerId: request.runnerId,
        previousLeaseId: current.leaseId, leaseId, leaseProofHash: tokenHash, leaseExpiresAt: expiresAt
      } }]);
    } else {
      throw new Error("worker_job_not_approved");
    }
    return {
      job: { id: job.id, digest: job.digest, state: job.state, plan: {
        projectId: plan.projectId, repository: plan.repository, branch: plan.branch,
        commit: plan.commit, target: plan.target, profile: plan.profile
      } },
      lease: { runnerId: request.runnerId, leaseId, token, expiresAt }
    };
  });
}


function workerLeaseRequest(input, extraKeys = []) {
  const keys = ["jobId", "digest", "runnerId", "leaseId", "token", "expectedExpiresAt", ...extraKeys];
  const request = exactDataObject(input, keys);
  if (!request) {
    let shape = "unreadable";
    try { shape = Reflect.ownKeys(input ?? {}).map(key => typeof key === "string" ? key : "[symbol]").sort().join(","); } catch {}
    throw new Error("invalid_worker_lease_mutation_shape:" + shape);
  }
  if (!safeId.test(String(request.jobId ?? ""))) throw new Error("invalid_worker_lease_job_id");
  if (!HASH.test(String(request.digest ?? ""))) throw new Error("invalid_worker_lease_digest");
  if (!safeId.test(String(request.runnerId ?? ""))) throw new Error("invalid_worker_lease_runner");
  if (!/^[a-f0-9]{32}$/.test(String(request.leaseId ?? ""))) throw new Error("invalid_worker_lease_id");
  if (!/^[a-f0-9]{64}$/.test(String(request.token ?? ""))) throw new Error("invalid_worker_lease_token");
  if (!Number.isSafeInteger(request.expectedExpiresAt)) throw new Error("invalid_worker_lease_expiry");
  return request;
}
function assertActiveWorkerLease(state, request, expectedStatus, now) {
  const audit = verifyAtomicAudit(ensureAuditRecords(state));
  if (!audit.valid) throw new Error("audit_integrity_failure");
  const job = ensureLifecycleJobs(state).find(item => item.id === request.jobId);
  if (!job) throw new Error("job_not_found");
  if (String(job.digest).toLowerCase() !== String(request.digest).toLowerCase() ||
      audit.digests[job.id] !== String(request.digest).toLowerCase() ||
      audit.states[job.id] !== job.state || job.state !== expectedStatus) {
    throw new Error("worker_lease_state_mismatch");
  }
  const current = audit.leases[job.id], stored = job.executionLease;
  if (!current || current.status !== expectedStatus || !stored ||
      stored.runnerId !== current.runnerId || stored.leaseId !== current.leaseId ||
      stored.tokenHash !== current.tokenHash || stored.expiresAt !== current.expiresAt ||
      stored.status !== current.status || current.runnerId !== request.runnerId ||
      current.leaseId !== request.leaseId) throw new Error("worker_lease_state_mismatch");
  if (request.expectedExpiresAt !== current.expiresAt) throw new Error("worker_lease_stale");
  if (current.expiresAt <= now) throw new Error("worker_lease_expired");
  const supplied = Buffer.from(createHash("sha256").update(request.token).digest("hex"), "hex");
  const expected = Buffer.from(current.tokenHash, "hex");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw new Error("worker_lease_invalid");
  }
  return { job, current };
}
export async function startLifecycleJobAtomic(file, input) {
  const request = workerLeaseRequest(input);
  return transactState(file, state => {
    const now = Date.now();
    const { job, current } = assertActiveWorkerLease(state, request, "prepared", now);
    const at = new Date(now).toISOString();
    job.state = "running";
    job.executionLease.status = "running";
    job.updatedAt = at;
    appendAtomicAudit(state, { jobId: job.id, from: "prepared", to: "running",
      actor: "runner:" + current.runnerId, note: "runner_execution_started", digest: job.digest,
      runnerId: current.runnerId, leaseId: current.leaseId, leaseProofHash: current.tokenHash,
      leaseExpiresAt: current.expiresAt });
    return { jobId: job.id, state: job.state, runnerId: current.runnerId, leaseId: current.leaseId, leaseExpiresAt: current.expiresAt };
  });
}
export async function renewLifecycleJobLeaseAtomic(file, input) {
  const request = workerLeaseRequest(input, ["leaseTtlMs"]);
  if (!Number.isSafeInteger(request.leaseTtlMs) || request.leaseTtlMs < 1000 || request.leaseTtlMs > 300000) {
    throw new Error("invalid_worker_lease_ttl");
  }
  return transactState(file, state => {
    const now = Date.now();
    const { job, current } = assertActiveWorkerLease(state, request, "running", now);
    const expiresAt = now + request.leaseTtlMs;
    if (expiresAt <= current.expiresAt) throw new Error("worker_lease_renewal_not_extending");
    job.executionLease.expiresAt = expiresAt;
    job.updatedAt = new Date(now).toISOString();
    appendAtomicAuditBatch(state, [{ event: "runner_lease_renewed", details: {
      jobId: job.id, digest: job.digest, actor: "runner:" + current.runnerId,
      runnerId: current.runnerId, leaseId: current.leaseId, leaseProofHash: current.tokenHash,
      previousExpiresAt: current.expiresAt, leaseExpiresAt: expiresAt
    } }]);
    return { jobId: job.id, state: job.state, runnerId: current.runnerId, leaseId: current.leaseId, leaseExpiresAt: expiresAt };
  });
}
export async function finishLifecycleJobAtomic(file, input) {
  const request = workerLeaseRequest(input, ["outcome", "resultDigest"]);
  if (!["completed", "failed"].includes(request.outcome) ||
      !(request.outcome === "completed" ? HASH.test(String(request.resultDigest ?? "")) :
        (request.resultDigest === null || HASH.test(String(request.resultDigest))))) {
    throw new Error("invalid_worker_execution_result");
  }
  return transactState(file, state => {
    const now = Date.now();
    const { job, current } = assertActiveWorkerLease(state, request, "running", now);
    const at = new Date(now).toISOString();
    job.state = request.outcome;
    job.executionLease.status = request.outcome;
    job.updatedAt = at;
    appendAtomicAudit(state, { jobId: job.id, from: "running", to: request.outcome,
      actor: "runner:" + current.runnerId, note: "runner_execution_" + request.outcome,
      digest: job.digest, runnerId: current.runnerId, leaseId: current.leaseId,
      leaseProofHash: current.tokenHash, leaseExpiresAt: current.expiresAt,
      resultDigest: request.resultDigest });
    return { jobId: job.id, state: job.state, runnerId: current.runnerId, resultDigest: request.resultDigest };
  });
}

export async function storeApprovalForLifecycleAtomic(file, input) {
  const record = exactDataObject(input, ["tokenId", "jobId", "binding", "expiresAt", "nonce", "approver", "approverRoles"]);
  const binding = record && snapshotApprovalBinding(record.binding);
  const approverRoles = record && normalizedApprovalRoles(record.approverRoles);
  if (!record || !binding || !/^[a-f0-9]{64}$/.test(String(record.tokenId ?? "")) ||
      !safeId.test(String(record.jobId ?? "")) || binding.jobId !== record.jobId ||
      !HASH.test(String(binding.digest ?? "")) || !validActorRef(record.approver) || !approverRoles ||
      !Number.isSafeInteger(record.expiresAt) || record.expiresAt <= Date.now() ||
      typeof record.nonce !== "string" || !/^[a-f0-9]{64}$/.test(record.nonce)) {
    throw new Error("invalid_approval");
  }
  return transactState(file, state => {
    const jobs = ensureLifecycleJobs(state); ensureAuditRecords(state);
    if (!Array.isArray(state.approvals) || !Array.isArray(state.events)) throw new Error('approval_state_schema_invalid');
    if (state.events.length >= MAX_LIFECYCLE_EVENTS) throw new Error('approval_event_capacity_exceeded');
    if (state.approvals.some(a => a.tokenId === record.tokenId)) throw new Error("approval_exists");
    const job = jobs.find(j => j.id === record.jobId);
    if (!job || job.state !== "pending" || String(job.digest).toLowerCase() !== String(binding.digest).toLowerCase()) {
      throw new Error("approval_job_not_pending_or_digest_mismatch");
    }
    const audit = verifyAtomicAudit(ensureAuditRecords(state));
    if (!audit.valid || audit.states[job.id] !== job.state || audit.digests[job.id] !== String(job.digest).toLowerCase()) {
      throw new Error("audit_integrity_failure");
    }
    if (state.approvals.length >= MAX_LIFECYCLE_APPROVALS) throw new Error('approval_capacity_exceeded');
    if (state.approvals.some(a => a.jobId === job.id && !a.used && a.expiresAt > Date.now())) {
      throw new Error("approval_already_issued");
    }
    const stored = { ...record, binding: { jobId: binding.jobId, projectId: binding.projectId, profile: binding.profile, target: binding.target, commit: binding.commit.toLowerCase(), digest: binding.digest.toLowerCase() }, approver: record.approver.toLowerCase(), approverRoles };
    state.approvals.push({ ...stored, used: false });
    state.events.push({ event: "approval_issued", jobId: job.id, at: new Date().toISOString() });
    appendAtomicAuditBatch(state, [{ event: "approval_issued", details: { approvalId: record.tokenId, jobId: job.id, digest: job.digest, approver: stored.approver, approverRoles, expiresAt: record.expiresAt } }]);
    return record.tokenId;
  });
}

export async function consumeApprovalAndTransitionAtomic(file, input) {
  const request = exactDataObject(input, ["tokenId", "binding", "consumerActorRef", "consumerRoles", "verifyApproval"]);
  const binding = request && snapshotApprovalBinding(request.binding);
  const consumerRoles = request && normalizedApprovalRoles(request.consumerRoles);
  if (!request || !binding || !/^[a-f0-9]{64}$/i.test(String(request.tokenId ?? "")) ||
      !safeId.test(String(binding.jobId ?? "")) || !HASH.test(String(binding.digest ?? "")) ||
      !validActorRef(request.consumerActorRef) || !consumerRoles || typeof request.verifyApproval !== "function") {
    throw new Error("invalid_approval_consume_request");
  }
  const consumerActorRef = request.consumerActorRef;
  return transactState(file, state => {
    const jobs = ensureLifecycleJobs(state); ensureAuditRecords(state);
    if (!Array.isArray(state.approvals) || !Array.isArray(state.events)) throw new Error('approval_state_schema_invalid');
    if (state.events.length >= MAX_LIFECYCLE_EVENTS) throw new Error('approval_event_capacity_exceeded');
    const approval = state.approvals.find(a => a.tokenId === request.tokenId);
    if (!approval || approval.used) throw new Error("approval_missing_or_used");
    if (!Number.isSafeInteger(approval.expiresAt) || approval.expiresAt <= Date.now()) throw new Error("approval_expired");
    if (approval.jobId !== binding.jobId || approval.binding?.jobId !== binding.jobId ||
        String(approval.binding?.digest ?? "").toLowerCase() !== String(binding.digest).toLowerCase()) {
      throw new Error("approval_binding_mismatch");
    }
    if (approval.approver === consumerActorRef) throw new Error("self_approval_not_allowed");
    if (request.verifyApproval(approval) !== true) throw new Error("approval_binding_mismatch");
    const job = jobs.find(j => j.id === binding.jobId);
    if (!job) throw new Error("job_not_found");
    if (job.state !== "pending" || String(job.digest).toLowerCase() !== String(binding.digest).toLowerCase()) {
      throw new Error("job_not_pending_or_digest_mismatch");
    }
    const audit = verifyAtomicAudit(ensureAuditRecords(state));
    if (!audit.valid || audit.states[job.id] !== job.state || audit.digests[job.id] !== String(job.digest).toLowerCase()) {
      throw new Error("audit_integrity_failure");
    }
    const from = job.state, at = new Date().toISOString();
    approval.used = true;
    state.events.push({ event: "approval_consumed", jobId: job.id, at });
    job.state = "approved";
    job.updatedAt = at;
    appendAtomicAuditBatch(state, [
      { event: "approval_consumed", details: { approvalId: request.tokenId, jobId: job.id, digest: job.digest, consumer: consumerActorRef, consumerRoles } },
      { event: "job_transition", details: { jobId: job.id, from, to: "approved", actor: consumerActorRef, note: "approval_consumed", digest: job.digest } }
    ]);
    return { approved: true, jobId: job.id, jobState: job.state, approverActorRef: approval.approver, consumerActorRef };
  });
}

export async function readAtomicLifecycle(file) {
  const state = await readState(file);
  if (state.lifecycleJobs !== undefined && !Array.isArray(state.lifecycleJobs)) return { jobs: [], auditRecords: [], integrity: { valid: false, reason: 'lifecycle_jobs_schema_invalid' } };
  if (state.auditRecords !== undefined && !Array.isArray(state.auditRecords)) return { jobs: [], auditRecords: [], integrity: { valid: false, reason: 'audit_records_schema_invalid' } };
  const jobs = state.lifecycleJobs ?? [], auditRecords = state.auditRecords ?? [];
  let integrity = verifyAtomicAudit(auditRecords);
  if (integrity.valid) {
    const jobIds = new Set();
    if (jobs.length !== Object.keys(integrity.states).length) integrity = { valid: false, reason: "job_audit_count_mismatch" };
    else for (const job of jobs) {
      let planValid = false;
      try {
        const safeStoredPlan = redact(job?.plan);
        planValid = JSON.stringify(safeStoredPlan) === JSON.stringify(job?.plan) && digestPayload(safeStoredPlan) === String(job?.digest ?? "").toLowerCase();
      } catch { planValid = false; }
      if (!planValid) { integrity = { valid: false, reason: "plan_digest_mismatch" }; break; }
      if (!job || !safeId.test(String(job.id ?? "")) || jobIds.has(job.id) || integrity.states[job.id] !== job.state || integrity.digests[job.id] !== String(job.digest ?? "").toLowerCase()) { integrity = { valid: false, reason: "job_audit_state_mismatch" }; break; }
      const auditedLease = integrity.leases?.[job.id], storedLease = job.executionLease;
      if (auditedLease) {
        if (!storedLease || storedLease.runnerId !== auditedLease.runnerId || storedLease.leaseId !== auditedLease.leaseId ||
            storedLease.tokenHash !== auditedLease.tokenHash || storedLease.expiresAt !== auditedLease.expiresAt ||
            storedLease.status !== auditedLease.status) { integrity = { valid: false, reason: "execution_lease_audit_mismatch" }; break; }
      } else if (storedLease !== undefined) { integrity = { valid: false, reason: "execution_lease_audit_mismatch" }; break; }
      jobIds.add(job.id);
    }
    if (integrity.valid) {
      const approvals = Array.isArray(state.approvals) ? state.approvals : [];
      if (approvals.length !== Object.keys(integrity.approvals).length) integrity = { valid: false, reason: "approval_audit_count_mismatch" };
      else for (const stored of approvals) {
        const audited = integrity.approvals[stored?.tokenId];
        if (!stored || !HASH.test(String(stored.tokenId ?? "")) || !audited || stored.jobId !== audited.jobId || String(stored.binding?.digest ?? "").toLowerCase() !== audited.digest || stored.approver !== audited.approver || JSON.stringify(stored.approverRoles) !== JSON.stringify(audited.approverRoles) || stored.expiresAt !== audited.expiresAt || stored.used !== audited.used) { integrity = { valid: false, reason: "approval_audit_mismatch" }; break; }
      }
    }
  }
  return { jobs, auditRecords, integrity };
}
