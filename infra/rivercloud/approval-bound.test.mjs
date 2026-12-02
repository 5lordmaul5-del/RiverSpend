import test from "node:test";
import assert from "node:assert/strict";
import { issueApproval, consumeApproval } from "./approval-bound.mjs";
import { createLifecycleJobAtomic, digestLifecyclePlan, transitionLifecycleJobAtomic, readAtomicLifecycle } from "./rc17-atomic-lifecycle.mjs";
import { readState, transactState } from "./rc11-state.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const plan = { jobId: "jobA", projectId: "riverspend", profile: "node-tests", target: "staging", commit: "a".repeat(40) };
const digest = digestLifecyclePlan(plan);
const binding = { ...plan, digest };
const approverActor = { actorRef: "a".repeat(64), roles: ["admin"] };
const consumerActor = { actorRef: "b".repeat(64), roles: ["operator"] };
const secret = "s".repeat(40);
async function sandbox(fn) { const root = await mkdtemp(path.join(os.tmpdir(), "rc26-")); try { await createLifecycleJobAtomic(path.join(root, "lifecycle.json"), { jobId: plan.jobId, digest, plan }); await fn(root); } finally { await rm(root, { recursive: true, force: true }); } }

test("approval is bound to verified actor references, exact plan and single use", async () => sandbox(async root => {
  const issued = await issueApproval({ storeDir: root, binding, secret, approverActor });
  assert.equal(issued.approverActorRef, approverActor.actorRef);
  assert.equal("approver" in issued, false);
  await assert.rejects(() => consumeApproval({ storeDir: root, binding, secret, token: issued.token }), /invalid_consumer_actor/);
  await assert.rejects(() => consumeApproval({ storeDir: root, binding, secret, token: issued.token, consumerActor: approverActor }), /self_approval_not_allowed/);
  const result = await consumeApproval({ storeDir: root, binding, secret, token: issued.token, consumerActor });
  assert.equal(result.approved, true); assert.equal(result.jobState, "approved");
  assert.equal(result.approverActorRef, approverActor.actorRef); assert.equal(result.consumerActorRef, consumerActor.actorRef);
  const lifecycle = await readAtomicLifecycle(path.join(root, "lifecycle.json"));
  assert.equal(lifecycle.jobs[0].state, "approved");
  assert.deepEqual(lifecycle.auditRecords.map(r => r.event), ["job_transition", "approval_issued", "approval_consumed", "job_transition"]);
  assert.equal(lifecycle.auditRecords[1].details.approver, approverActor.actorRef);
  assert.deepEqual(lifecycle.auditRecords[1].details.approverRoles, ["admin"]);
  assert.equal(lifecycle.auditRecords[2].details.consumer, consumerActor.actorRef);
  assert.deepEqual(lifecycle.auditRecords[2].details.consumerRoles, ["operator"]);
  assert.equal(lifecycle.auditRecords[3].details.note, "approval_consumed");
  const state = await readState(path.join(root, "lifecycle.json"));
  assert.equal(state.approvals[0].approver, approverActor.actorRef);
  assert.deepEqual(state.approvals[0].approverRoles, ["admin"]);
  assert.equal(Object.values(lifecycle.integrity.approvals).filter(a => a.used).length, 1);
  await assert.rejects(() => consumeApproval({ storeDir: root, binding, secret, token: issued.token, consumerActor }), /used/);
}));

test("approval cannot be applied to a changed commit", async () => sandbox(async root => {
  const issued = await issueApproval({ storeDir: root, binding, secret, approverActor });
  const changed = { ...binding, commit: "c".repeat(40) };
  await assert.rejects(() => consumeApproval({ storeDir: root, binding: changed, secret, token: issued.token, consumerActor }), /binding_mismatch/);
  const state = await readState(path.join(root, "lifecycle.json")); assert.equal(state.approvals[0].used, false);
  const lifecycle = await readAtomicLifecycle(path.join(root, "lifecycle.json")); assert.equal(lifecycle.jobs[0].state, "pending"); assert.equal(lifecycle.auditRecords.length, 2); assert.equal(lifecycle.integrity.valid, true);
}));

test("two concurrent consume attempts can succeed only once", async () => sandbox(async root => {
  const issued = await issueApproval({ storeDir: root, binding, secret, approverActor });
  const results = await Promise.allSettled([consumeApproval({ storeDir: root, binding, secret, token: issued.token, consumerActor }), consumeApproval({ storeDir: root, binding, secret, token: issued.token, consumerActor })]);
  assert.equal(results.filter(x => x.status === "fulfilled").length, 1); assert.equal(results.filter(x => x.status === "rejected").length, 1);
  const lifecycle = await readAtomicLifecycle(path.join(root, "lifecycle.json")); assert.equal(lifecycle.jobs[0].state, "approved"); assert.equal(lifecycle.auditRecords.length, 4); assert.equal(lifecycle.integrity.valid, true);
}));

test("rejects malformed digest and placeholder secrets", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc26-"));
  try {
    await assert.rejects(() => issueApproval({ storeDir: root, binding: { ...binding, digest: "not-a-digest" }, secret, approverActor }), /invalid_approval_request/);
    await assert.rejects(() => issueApproval({ storeDir: root, binding, secret: "CHANGE_ME_" + "s".repeat(40), approverActor }), /invalid_approval_request/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("approval issuance requires a matching pending lifecycle job", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc26-"));
  try { await assert.rejects(() => issueApproval({ storeDir: root, binding, secret, approverActor }), /approval_job_not_pending/); }
  finally { await rm(root, { recursive: true, force: true }); }
});

test("failed consumption leaves approval unused and does not append consume event", async () => sandbox(async root => {
  const issued = await issueApproval({ storeDir: root, binding, secret, approverActor });
  await transitionLifecycleJobAtomic(path.join(root, "lifecycle.json"), { jobId: binding.jobId, to: "rejected", actor: "separate-test-transition" });
  await assert.rejects(() => consumeApproval({ storeDir: root, binding, secret, token: issued.token, consumerActor }), /job_not_pending/);
  const state = await readState(path.join(root, "lifecycle.json")); assert.equal(state.approvals[0].used, false); assert.equal(state.events.filter(e => e.event === "approval_consumed").length, 0);
  const lifecycle = await readAtomicLifecycle(path.join(root, "lifecycle.json")); assert.equal(lifecycle.jobs[0].state, "rejected"); assert.equal(lifecycle.integrity.valid, true);
}));

test("approval rejects unverified labels and actors without approval roles", async () => sandbox(async root => {
  await assert.rejects(() => issueApproval({ storeDir: root, binding, secret, approverActor: "reviewer" }), /invalid_approval_actor/);
  await assert.rejects(() => issueApproval({ storeDir: root, binding, secret, approverActor: { actorRef: "c".repeat(64), roles: ["viewer"] } }), /invalid_approval_actor/);
  await assert.rejects(() => consumeApproval({ storeDir: root, binding, secret, token: "d".repeat(64), consumerActor: { actorRef: "e".repeat(64), roles: ["auditor"] } }), /invalid_consumer_actor/);
}));

test("approval actor accessors are rejected without evaluation", async () => sandbox(async root => {
  let calls = 0; const hostile = { roles: ["admin"] };
  Object.defineProperty(hostile, "actorRef", { enumerable: true, get() { calls++; return "f".repeat(64); } });
  await assert.rejects(() => issueApproval({ storeDir: root, binding, secret, approverActor: hostile }), /invalid_approval_actor/);
  assert.equal(calls, 0);
}));

test("approval token is bound to approver actor and role snapshot", async () => sandbox(async root => {
  const issued = await issueApproval({ storeDir: root, binding, secret, approverActor });
  await transactState(path.join(root, "lifecycle.json"), state => { state.approvals[0].approverRoles = ["viewer"]; });
  await assert.rejects(() => consumeApproval({ storeDir: root, binding, secret, token: issued.token, consumerActor }), /binding_mismatch/);
  const lifecycle = await readAtomicLifecycle(path.join(root, "lifecycle.json"));
  assert.equal(lifecycle.integrity.valid, false);
  assert.equal(lifecycle.integrity.reason, "approval_audit_mismatch");
}));
