import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createProxyApiServer } from "./rc34-proxy-api.mjs";
import { readState } from "./rc11-state.mjs";
import { verifyAtomicAudit } from "./rc17-atomic-lifecycle.mjs";

const issuer = "https://issuer.example.test";
const audience = "rivercloud-lifecycle-test";
const actorSecret = "rivercloud-test-actor-pseudonym-secret-32";
const groupRoleMap = { operator: "operator", admin: "admin", viewer: "viewer", auditor: "auditor" };
const plan = Object.freeze({
  projectId: "riverspend",
  profile: "node-tests",
  target: "staging",
  commit: "a".repeat(40)
});

function tokenFor(subject, group) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: issuer, sub: subject, aud: audience, iat: now, exp: now + 300, groups: [group] };
  return "test." + Buffer.from(JSON.stringify(claims)).toString("base64url");
}

// This verifier deliberately accepts only synthetic test tokens. It is not OIDC/JWT verification.
async function verifyTestToken(token) {
  if (typeof token !== "string" || !token.startsWith("test.")) throw new Error("test_token_required");
  return JSON.parse(Buffer.from(token.slice(5), "base64url").toString("utf8"));
}

function actorRef(subject) {
  return createHmac("sha256", actorSecret)
    .update("rivercloud-actor-v1\0")
    .update(issuer)
    .update("\0")
    .update(subject)
    .digest("hex");
}

async function withApi(run) {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc36-api-"));
  const server = createProxyApiServer({
    trustedProxyAddress: "127.0.0.1",
    groupRoleMap,
    actorPseudonymSecret: actorSecret,
    actorIssuer: issuer,
    oidcAudience: audience,
    groupsClaim: "groups",
    verifyIdentityToken: verifyTestToken,
    storeFile: path.join(root, "state.json")
  });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    await run("http://127.0.0.1:" + server.address().port, root);
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
}

async function call(base, subject, group, route, { method = "GET", body } = {}) {
  const headers = { authorization: "Bearer " + tokenFor(subject, group) };
  const options = { method, headers };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  return fetch(base + route, options);
}

test("RC-170 API creates lifecycle jobs and enforces two-person one-use approval", async () => withApi(async (base, root) => {
  const createdResponse = await call(base, "planner-1", "operator", "/api/lifecycle/jobs/create", { method: "POST", body: plan });
  assert.equal(createdResponse.status, 202);
  const created = await createdResponse.json();
  assert.equal(created.execution, "not_started");
  assert.equal(created.job.state, "pending");
  assert.match(created.job.id, /^[a-f0-9]{32}$/);

  const duplicateResponse = await call(base, "planner-1", "operator", "/api/lifecycle/jobs/create", { method: "POST", body: plan });
  assert.equal(duplicateResponse.status, 200);
  assert.equal((await duplicateResponse.json()).duplicate, true);

  const binding = { jobId: created.job.id, ...plan, digest: created.job.digest };
  const issueResponse = await call(base, "approver-1", "admin", "/api/lifecycle/approvals/issue", { method: "POST", body: { binding } });
  assert.equal(issueResponse.status, 201);
  const issued = await issueResponse.json();
  assert.equal(issued.execution, "not_started");
  assert.match(issued.approval.token, /^[a-f0-9]{64}$/);

  const selfConsume = await call(base, "approver-1", "admin", "/api/lifecycle/approvals/consume", {
    method: "POST", body: { binding, token: issued.approval.token }
  });
  assert.equal(selfConsume.status, 409);
  assert.equal((await selfConsume.json()).error, "self_approval_not_allowed");

  const tamperedBinding = { ...binding, commit: "b".repeat(40) };
  const tamperedConsume = await call(base, "executor-2", "operator", "/api/lifecycle/approvals/consume", {
    method: "POST", body: { binding: tamperedBinding, token: issued.approval.token }
  });
  assert.equal(tamperedConsume.status, 409);
  assert.equal((await tamperedConsume.json()).error, "approval_binding_mismatch");

  const consumedResponse = await call(base, "executor-2", "operator", "/api/lifecycle/approvals/consume", {
    method: "POST", body: { binding, token: issued.approval.token }
  });
  assert.equal(consumedResponse.status, 200);
  const consumed = await consumedResponse.json();
  assert.equal(consumed.approval.approved, true);
  assert.equal(consumed.approval.jobState, "approved");
  assert.equal(consumed.execution, "not_started");

  const replay = await call(base, "executor-3", "operator", "/api/lifecycle/approvals/consume", {
    method: "POST", body: { binding, token: issued.approval.token }
  });
  assert.equal(replay.status, 409);
  assert.equal((await replay.json()).error, "approval_missing_or_used");

  const listedResponse = await call(base, "planner-1", "operator", "/api/lifecycle/jobs");
  assert.equal(listedResponse.status, 200);
  const listed = await listedResponse.json();
  assert.equal(listed.integrity.valid, true);
  assert.equal(listed.jobs.find(job => job.id === created.job.id).state, "approved");

  const stored = await readState(path.join(root, "lifecycle.json"));
  assert.equal(stored.lifecycleJobs[0].plan.repository, "5lordmaul5-del/RiverSpend");
  assert.equal(stored.lifecycleJobs[0].plan.branch, "main");
  assert.equal(JSON.stringify(stored).includes(issued.approval.token), false);
  assert.equal(stored.approvals[0].tokenId, createHash("sha256").update(issued.approval.token).digest("hex"));
  assert.equal(verifyAtomicAudit(stored.auditRecords).valid, true);
}));

test("RC-170 API rejects viewers and non-exact lifecycle plan/binding inputs", async () => withApi(async base => {
  const deniedCreate = await call(base, "viewer-1", "viewer", "/api/lifecycle/jobs/create", { method: "POST", body: plan });
  assert.equal(deniedCreate.status, 403);
  assert.equal((await deniedCreate.json()).error, "permission_denied");

  const extraPlan = { ...plan, branch: "attacker-controlled" };
  const invalidPlan = await call(base, "planner-2", "operator", "/api/lifecycle/jobs/create", { method: "POST", body: extraPlan });
  assert.equal(invalidPlan.status, 400);
  assert.equal((await invalidPlan.json()).error, "invalid_lifecycle_plan");

  const issueWithoutBinding = await call(base, "approver-2", "admin", "/api/lifecycle/approvals/issue", { method: "POST", body: { binding: { ...plan, extra: true } } });
  assert.equal(issueWithoutBinding.status, 400);
  assert.equal((await issueWithoutBinding.json()).error, "invalid_approval_binding");
}));

test("RC-170 API revocation blocks lifecycle routes for the revoked actor", async () => withApi(async base => {
  const targetRef = actorRef("revoked-planner");
  const revoke = await call(base, "security-admin", "admin", "/api/actors/revoke", {
    method: "POST", body: { actorRef: targetRef, reason: "test-only revocation" }
  });
  assert.equal(revoke.status, 202);

  const blocked = await call(base, "revoked-planner", "operator", "/api/lifecycle/jobs");
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).error, "actor_revoked");
}));
