import http from "node:http";
import { createHmac } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { queuePlan, listQueue, listRevocations, isActorRevoked, revokeActor, unrevokeActor } from "./queue.mjs";
import { hasPermission, validateIdentityClaims } from "./rc13-identity.mjs";
import { createOidcTokenVerifier } from "./oidc-jwt.mjs";
import { rejectDuplicateObjectKeys } from "./json-duplicate-keys.mjs";
import { validateGroupRoleMap } from "./rc34-group-role-map.mjs";
import { exactDataObject, validateDeployRequest } from "./engine.mjs";
import { digestLifecyclePlan, createLifecycleJobAtomic, readAtomicLifecycle } from "./rc17-atomic-lifecycle.mjs";
import { issueApproval, consumeApproval } from "./approval-bound.mjs";

const MAX_BODY = 8192;
const MAX_GROUPS = 20;
const MAX_GROUP_HEADER = 2048;
const MAX_GROUP_LENGTH = 128;
const KNOWN_ROLES = new Set(["owner", "admin", "operator", "auditor", "viewer"]);
const POLICY_ERRORS = new Set(["invalid_request", "project_not_allowlisted", "target_not_allowed", "immutable_commit_sha_required", "branch_not_allowlisted", "profile_not_allowed"]);
const CAPACITY_ERRORS = new Set(["queue_capacity_exceeded", "state_file_too_large", "state_lock_timeout", "revocation_capacity_exceeded", "lifecycle_job_capacity_exceeded", "approval_capacity_exceeded", "approval_event_capacity_exceeded", "audit_capacity_exceeded", "audit_integrity_failure", "lifecycle_integrity_failure", "lifecycle_jobs_schema_invalid", "audit_records_schema_invalid", "approval_state_schema_invalid"]);
const LIFECYCLE_CONFLICT_ERRORS = new Set(["approval_already_issued", "approval_job_not_pending_or_digest_mismatch", "approval_missing_or_used", "approval_expired", "self_approval_not_allowed", "approval_binding_mismatch", "job_not_pending_or_digest_mismatch"]);
const LIFECYCLE_INPUT_ERRORS = new Set(["invalid_approval_request", "invalid_approval", "invalid_approval_consume_request", "invalid_approval_actor", "invalid_consumer_actor"]);

export const DEFAULT_GROUP_ROLE_MAP = Object.freeze({
  RiverCloudOwners: "owner",
  RiverCloudAdmins: "admin",
  RiverCloudOperators: "operator",
  RiverCloudAuditors: "auditor",
  RiverCloudViewers: "viewer"
});

function normalizeAddress(value) {
  return typeof value === "string" && value.startsWith("::ffff:") ? value.slice(7) : value;
}

function rawHeaderCount(req, name) {
  const raw = req.rawHeaders;
  if (!Array.isArray(raw)) return 0;
  let count = 0;
  for (let i = 0; i < raw.length; i += 2) {
    if (typeof raw[i] === "string" && raw[i].toLowerCase() === name) count++;
  }
  return count;
}

function snapshotVerifiedClaims(input) {
  try {
    if (!input || typeof input !== "object" || Array.isArray(input)) return null;
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) return null;
    const keys = Reflect.ownKeys(input);
    if (keys.length > 64 || keys.some(key => typeof key !== "string")) return null;
    const out = Object.create(null);
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value")) return null;
      out[key] = descriptor.value;
    }
    return out;
  } catch { return null; }
}
function snapshotGroups(input) {
  try {
    if (!Array.isArray(input) || input.length > MAX_GROUPS || Object.getPrototypeOf(input) !== Array.prototype ||
        Object.getOwnPropertySymbols(input).length) return null;
    const keys = Reflect.ownKeys(input);
    if (keys.length !== input.length + 1 || !keys.includes("length")) return null;
    const groups = [];
    for (let index = 0; index < input.length; index++) {
      const descriptor = Object.getOwnPropertyDescriptor(input, String(index));
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value") ||
          typeof descriptor.value !== "string" || !descriptor.value.trim() ||
          descriptor.value.length > MAX_GROUP_LENGTH || /[\r\n\0,]/.test(descriptor.value)) return null;
      groups.push(descriptor.value);
    }
    if (new Set(groups).size !== groups.length) return null;
    return groups;
  } catch { return null; }
}
function actorFromVerifiedClaims(input, groupRoleMap, groupsClaim, expectedIssuer, expectedAudience) {
  const claims = snapshotVerifiedClaims(input);
  if (!claims) return null;
  const groups = snapshotGroups(claims[groupsClaim]);
  if (!groups) return null;
  const roles = [...new Set(groups.map(group => groupRoleMap.get(group)).filter(Boolean))];
  const validated = validateIdentityClaims({
    issuer: claims.iss,
    subject: claims.sub,
    audience: claims.aud,
    issuedAt: Number.isSafeInteger(claims.iat) ? claims.iat * 1000 : NaN,
    expiresAt: Number.isSafeInteger(claims.exp) ? claims.exp * 1000 : NaN,
    roles: roles.length ? roles : ["viewer"]
  }, { expectedIssuer, expectedAudience, verifyIssuer: () => true });
  if (!validated.ok) return null;
  return { ...validated.actor, roles, groups };
}


function createActorRef(issuer, subject, secret) {
  return createHmac("sha256", secret)
    .update("rivercloud-actor-v1\0")
    .update(issuer)
    .update("\0")
    .update(subject)
    .digest("hex");
}

function validateActorIssuer(value) {
  if (typeof value !== "string" || !value || value !== value.trim() || value.length > 2048) throw new Error("actor_issuer_invalid");
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error("actor_issuer_invalid"); }
  if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("actor_issuer_invalid");
  return value;
}

function validateLifecyclePlan(input) {
  const plan = exactDataObject(input, ["projectId", "profile", "target", "commit"]);
  if (!plan || plan.projectId !== "riverspend" || !["node-static", "node-tests"].includes(plan.profile) ||
      plan.target !== "staging" || typeof plan.commit !== "string" || !/^[a-f0-9]{40}$/i.test(plan.commit)) {
    throw Object.assign(new Error("invalid_lifecycle_plan"), { status: 400 });
  }
  const deployment = validateDeployRequest({ projectId: plan.projectId, branch: "main", commit: plan.commit, target: plan.target });
  return Object.freeze({ ...deployment, profile: plan.profile });
}

function validateApprovalBinding(input) {
  const binding = exactDataObject(input, ["jobId", "projectId", "profile", "target", "commit", "digest"]);
  if (!binding || typeof binding.jobId !== "string" || !/^[a-f0-9]{32,64}$/i.test(binding.jobId) ||
      binding.projectId !== "riverspend" || !["node-static", "node-tests"].includes(binding.profile) ||
      binding.target !== "staging" || typeof binding.commit !== "string" || !/^[a-f0-9]{40}$/i.test(binding.commit) ||
      typeof binding.digest !== "string" || !/^[a-f0-9]{64}$/i.test(binding.digest)) {
    throw Object.assign(new Error("invalid_approval_binding"), { status: 400 });
  }
  return Object.freeze({ jobId: binding.jobId.toLowerCase(), projectId: binding.projectId, profile: binding.profile,
    target: binding.target, commit: binding.commit.toLowerCase(), digest: binding.digest.toLowerCase() });
}

function validateRevocationInput(input, allowReason) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.getPrototypeOf(input) !== Object.prototype) throw Object.assign(new Error("invalid_revocation_request"), { status: 400 });
  const keys = Object.keys(input);
  const allowed = allowReason ? ["actorRef", "reason"] : ["actorRef"];
  if (!keys.length || keys.some(key => !allowed.includes(key)) || !keys.includes("actorRef")) throw Object.assign(new Error("invalid_revocation_request"), { status: 400 });
  if (typeof input.actorRef !== "string" || !/^[a-f0-9]{64}$/i.test(input.actorRef)) throw Object.assign(new Error("invalid_actor_ref"), { status: 400 });
  const reason = allowReason ? (input.reason ?? "") : "";
  if (typeof reason !== "string" || reason.length > 256 || /[\r\n\0]/.test(reason)) throw Object.assign(new Error("invalid_revocation_reason"), { status: 400 });
  return { actorRef: input.actorRef.toLowerCase(), reason: reason.trim() };
}

async function readBody(req) {
  // Reject ambiguous framing/media-type headers before interpreting the body.
  // Node's parser rejects most framing conflicts, but the API also checks the
  // raw header multiplicity so duplicate Content-Type cannot select one value.
  const contentTypeCount = rawHeaderCount(req, "content-type");
  const contentLengthCount = rawHeaderCount(req, "content-length");
  const transferEncodingCount = rawHeaderCount(req, "transfer-encoding");
  if (contentTypeCount !== 1 || contentLengthCount > 1 || transferEncodingCount > 1 ||
      (contentLengthCount > 0 && transferEncodingCount > 0)) {
    throw Object.assign(new Error("request_headers_ambiguous"), { status: 400 });
  }
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if (contentType.split(";")[0].trim() !== "application/json") throw Object.assign(new Error("json_required"), { status: 415 });
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("body_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  try {
    const raw = Buffer.concat(chunks).toString("utf8");
    rejectDuplicateObjectKeys(raw);
    return JSON.parse(raw);
  }
  catch { throw Object.assign(new Error("invalid_json"), { status: 400 }); }
}

function respond(res, status, data) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'"
  });
  res.end(JSON.stringify(data));
}

export function createProxyApiServer({
  host = "127.0.0.1",
  port = 0,
  trustedProxyAddress = "172.31.250.3",
  groupRoleMap = DEFAULT_GROUP_ROLE_MAP,
  actorPseudonymSecret = process.env.RIVERCLOUD_ACTOR_PSEUDONYM_SECRET || "",
  actorIssuer = process.env.RIVERCLOUD_ACTOR_ISSUER || "",
  oidcAudience = process.env.RIVERCLOUD_OIDC_AUDIENCE || process.env.RIVERCLOUD_OIDC_CLIENT_ID || "",
  groupsClaim = process.env.RIVERCLOUD_OIDC_GROUPS_CLAIM || "groups",
  verifyIdentityToken,
  storeFile = path.resolve(process.env.RIVERCLOUD_QUEUE_DIR || "./queue-data/state.json")
} = {}) {
  if (!["127.0.0.1", "::1", "0.0.0.0"].includes(host)) throw new Error("invalid_api_bind_host");
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("invalid_port");
  if (typeof trustedProxyAddress !== "string" || !trustedProxyAddress.trim() || trustedProxyAddress.length > 64) throw new Error("invalid_trusted_proxy");
  if (typeof actorPseudonymSecret !== "string" || actorPseudonymSecret.length < 32 || actorPseudonymSecret.startsWith("CHANGE_ME")) throw new Error("actor_pseudonym_secret_required");
  const trustedActorIssuer = validateActorIssuer(actorIssuer);
  const rolesByGroup = validateGroupRoleMap(groupRoleMap);
  if (typeof oidcAudience !== "string" || !oidcAudience.trim() || oidcAudience.length > 512) throw new Error("oidc_audience_required");
  if (typeof groupsClaim !== "string" || !/^[A-Za-z0-9_.-]{1,128}$/.test(groupsClaim)) throw new Error("oidc_groups_claim_invalid");
  if (typeof verifyIdentityToken !== "function") throw new Error("oidc_token_verifier_required");
  const lifecycleFile = path.join(path.dirname(storeFile), "lifecycle.json");
  // Domain-separated subkey: approval MACs cannot be reused as actor pseudonyms.
  const approvalSecret = createHmac("sha256", actorPseudonymSecret).update("rivercloud-approval-token-v1\\0").digest("hex");

  const server = http.createServer(async (req, res) => {
    try {
      if (normalizeAddress(req.socket.remoteAddress) !== normalizeAddress(trustedProxyAddress)) {
        return respond(res, 403, { error: "untrusted_proxy" });
      }
      if (rawHeaderCount(req, "authorization") !== 1) return respond(res, 401, { error: "identity_required" });
      const authorization = req.headers.authorization;
      if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) return respond(res, 401, { error: "identity_required" });
      const token = authorization.slice(7);
      if (!token || token.length > 16_384 || /[\s,]/.test(token)) return respond(res, 401, { error: "identity_required" });
      let verifiedClaims;
      try { verifiedClaims = await verifyIdentityToken(token); }
      catch { return respond(res, 401, { error: "identity_invalid" }); }
      const actor = actorFromVerifiedClaims(verifiedClaims, rolesByGroup, groupsClaim, trustedActorIssuer, oidcAudience);
      if (!actor) return respond(res, 401, { error: "identity_invalid" });
      if (!actor.roles.length) return respond(res, 403, { error: "role_not_mapped" });
      const actorRef = createActorRef(actor.issuer, actor.subject, actorPseudonymSecret);
      if (await isActorRevoked(storeFile, actorRef)) return respond(res, 403, { error: "actor_revoked" });

      const url = new URL(req.url || "/", "http://rivercloud.internal");
      const routes = new Map([
        ["/api/health", { method: "GET", permission: "read_status" }],
        ["/api/jobs", { method: "GET", permission: "read_jobs" }],
        ["/api/plan", { method: "POST", permission: "manage_projects" }],
        ["/api/actors/revocations", { method: "GET", permission: "manage_users" }],
        ["/api/actors/revoke", { method: "POST", permission: "manage_users" }],
        ["/api/actors/unrevoke", { method: "POST", permission: "manage_users" }],
        ["/api/lifecycle/jobs", { method: "GET", permission: "read_jobs" }],
        ["/api/lifecycle/jobs/create", { method: "POST", permission: "manage_projects" }],
        ["/api/lifecycle/approvals/issue", { method: "POST", permission: "approve_jobs" }],
        ["/api/lifecycle/approvals/consume", { method: "POST", permission: "approve_jobs" }]
      ]);
      const route = routes.get(url.pathname);
      if (!route) return respond(res, 404, { error: "not_found" });
      if (req.method !== route.method) return respond(res, 405, { error: "method_not_allowed", allow: route.method });
      if (!hasPermission(actor, route.permission)) return respond(res, 403, { error: "permission_denied" });

      if (route.method === "GET" && url.pathname === "/api/health") {
        return respond(res, 200, { status: "proxy_identity_api_prototype", executionEnabled: false });
      }
      if (route.method === "GET" && url.pathname === "/api/jobs") {
        return respond(res, 200, { jobs: await listQueue(storeFile) });
      }
      if (route.method === "GET" && url.pathname === "/api/lifecycle/jobs") {
        const lifecycle = await readAtomicLifecycle(lifecycleFile);
        if (!lifecycle.integrity.valid) throw Object.assign(new Error("lifecycle_integrity_failure"), { status: 503 });
        const jobs = lifecycle.jobs.map(job => ({ id: job.id, digest: job.digest, state: job.state, createdAt: job.createdAt, updatedAt: job.updatedAt }));
        return respond(res, 200, { jobs, integrity: { valid: true, auditRecords: lifecycle.auditRecords.length } });
      }
      if (route.method === "POST" && url.pathname === "/api/lifecycle/jobs/create") {
        const plan = validateLifecyclePlan(await readBody(req));
        const digest = digestLifecyclePlan(plan);
        const jobId = digest.slice(0, 32);
        let job, duplicate = false;
        try {
          job = await createLifecycleJobAtomic(lifecycleFile, { jobId, digest, plan, actor: actorRef });
        } catch (error) {
          if (error?.message !== "job_exists") throw error;
          const lifecycle = await readAtomicLifecycle(lifecycleFile);
          if (!lifecycle.integrity.valid) throw Object.assign(new Error("lifecycle_integrity_failure"), { status: 503 });
          job = lifecycle.jobs.find(item => item.id === jobId && item.digest === digest);
          if (!job) throw error;
          duplicate = true;
        }
        return respond(res, duplicate ? 200 : 202, {
          job: { id: job.id, digest: job.digest, state: job.state, createdAt: job.createdAt },
          duplicate, execution: "not_started"
        });
      }
      if (route.method === "POST" && url.pathname === "/api/lifecycle/approvals/issue") {
        const request = exactDataObject(await readBody(req), ["binding"]);
        if (!request) throw Object.assign(new Error("invalid_approval_binding"), { status: 400 });
        const binding = validateApprovalBinding(request.binding);
        const issued = await issueApproval({ storeDir: path.dirname(lifecycleFile), binding, secret: approvalSecret,
          approverActor: { actorRef, roles: actor.roles } });
        return respond(res, 201, { approval: { token: issued.token, expiresAt: issued.expiresAt, binding: issued.binding }, execution: "not_started" });
      }
      if (route.method === "POST" && url.pathname === "/api/lifecycle/approvals/consume") {
        const request = exactDataObject(await readBody(req), ["binding", "token"]);
        if (!request || typeof request.token !== "string" || !/^[a-f0-9]{64}$/.test(request.token)) {
          throw Object.assign(new Error("invalid_approval"), { status: 400 });
        }
        const binding = validateApprovalBinding(request.binding);
        const consumed = await consumeApproval({ storeDir: path.dirname(lifecycleFile), binding, secret: approvalSecret,
          token: request.token, consumerActor: { actorRef, roles: actor.roles } });
        return respond(res, 200, { approval: consumed, execution: "not_started" });
      }
      if (route.method === "GET" && url.pathname === "/api/actors/revocations") {
        return respond(res, 200, { revocations: await listRevocations(storeFile) });
      }
      if (route.method === "POST" && url.pathname === "/api/actors/revoke") {
        const input = validateRevocationInput(await readBody(req), true);
        const result = await revokeActor(storeFile, { actorRef: input.actorRef, reason: input.reason, revokedBy: actorRef, roles: actor.roles });
        return respond(res, result.duplicate ? 200 : 202, { revocation: result.revocation, duplicate: result.duplicate });
      }
      if (route.method === "POST" && url.pathname === "/api/actors/unrevoke") {
        const input = validateRevocationInput(await readBody(req), false);
        const result = await unrevokeActor(storeFile, { actorRef: input.actorRef, revokedBy: actorRef, roles: actor.roles });
        return respond(res, 200, { removed: result.removed, duplicate: result.duplicate });
      }
      if (route.method === "POST" && url.pathname === "/api/plan") {
        const input = await readBody(req);
        const result = await queuePlan(storeFile, input, { actorRef, roles: actor.roles });
        const responseJob = result.duplicate
          ? { id: result.job.id, digest: result.job.digest, state: result.job.state }
          : result.job;
        return respond(res, result.duplicate ? 200 : 202, {
          job: responseJob,
          duplicate: result.duplicate,
          notice: "Plan only; no build or deployment is executed."
        });
      }
      return respond(res, 404, { error: "not_found" });
    } catch (e) {
      const status = e.status || (LIFECYCLE_CONFLICT_ERRORS.has(e.message) ? 409 : LIFECYCLE_INPUT_ERRORS.has(e.message) || POLICY_ERRORS.has(e.message) ? 400 : CAPACITY_ERRORS.has(e.message) ? 503 : 500);
      const error = status >= 500 && !CAPACITY_ERRORS.has(e.message) ? "internal_error" : e.message || "request_failed";
      return respond(res, status, { error });
    }
  });

  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.timeout = 15_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 100;
  return server;
}

export function startProxyApiServer(options = {}) {
  const actorIssuer = options.actorIssuer ?? process.env.RIVERCLOUD_ACTOR_ISSUER ?? "";
  const oidcAudience = options.oidcAudience ?? process.env.RIVERCLOUD_OIDC_AUDIENCE ?? process.env.RIVERCLOUD_OIDC_CLIENT_ID ?? "";
  const verifyIdentityToken = options.verifyIdentityToken ?? createOidcTokenVerifier({ issuer: actorIssuer, audience: oidcAudience });
  const server = createProxyApiServer({ ...options, actorIssuer, oidcAudience,
    groupsClaim: options.groupsClaim ?? process.env.RIVERCLOUD_OIDC_GROUPS_CLAIM ?? "groups", verifyIdentityToken });
  server.listen(options.port ?? 0, options.host ?? "127.0.0.1");
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.RIVERCLOUD_API_HOST || "127.0.0.1";
  const port = Number(process.env.RIVERCLOUD_API_PORT || 8788);
  const trustedProxyAddress = process.env.RIVERCLOUD_TRUSTED_PROXY_IP || "172.31.250.3";
  const server = startProxyApiServer({ host, port, trustedProxyAddress });
  server.once("listening", () => console.log("RiverCloud proxy-identity API prototype listening on " + host + ":" + server.address().port));
  server.once("error", e => { console.error("RiverCloud API startup failed:", e.message); process.exitCode = 1; });
}
