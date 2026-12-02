import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createLifecycleJobAtomic, digestLifecyclePlan, storeApprovalForLifecycleAtomic, consumeApprovalAndTransitionAtomic, readAtomicLifecycle, transitionLifecycleJobAtomic } from "./rc17-atomic-lifecycle.mjs";
import { readState, transactState } from "./rc11-state.mjs";
import { claimExecutionLease, startExecution } from "./rc7-worker.mjs";

const plan = Object.freeze({
  projectId: "riverspend",
  repository: "5lordmaul5-del/RiverSpend",
  branch: "main",
  commit: "a".repeat(40),
  target: "staging",
  status: "planned_not_queued",
  profile: "node-tests"
});
const tokenId = "b".repeat(64);

async function sandbox(run) {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc171-worker-lease-"));
  const file = path.join(root, "lifecycle.json");
  try { await run(file); } finally { await rm(root, { recursive: true, force: true }); }
}
async function approvedJob(file) {
  const digest = digestLifecyclePlan(plan);
  const jobId = digest.slice(0, 32);
  await createLifecycleJobAtomic(file, { jobId, digest, plan, actor: "planner-test" });
  const binding = { jobId, projectId: plan.projectId, profile: plan.profile, target: plan.target, commit: plan.commit, digest };
  await storeApprovalForLifecycleAtomic(file, {
    tokenId, jobId, binding, expiresAt: Date.now() + 60_000, nonce: "c".repeat(64),
    approver: "d".repeat(64), approverRoles: ["admin"]
  });
  await consumeApprovalAndTransitionAtomic(file, {
    tokenId, binding, consumerActorRef: "e".repeat(64), consumerRoles: ["operator"], verifyApproval: () => true
  });
  return { jobId, digest };
}

test("RC-171 worker claims only an approved lifecycle job and stores only a lease hash", async () => sandbox(async file => {
  const { jobId, digest } = await approvedJob(file);
  const claimed = await claimExecutionLease({ storeFile: file, jobId, digest, runnerId: "worker-a", leaseTtlMs: 30_000 });
  assert.equal(claimed.workerMode, "lease_only");
  assert.equal(claimed.execution, "not_started");
  assert.equal(claimed.job.status, "specification_only");
  assert.equal(claimed.lease.runnerId, "worker-a");
  assert.match(claimed.lease.token, /^[a-f0-9]{64}$/);
  const state = await readState(file);
  assert.equal(state.lifecycleJobs[0].state, "prepared");
  assert.equal(state.lifecycleJobs[0].executionLease.tokenHash, createHash("sha256").update(claimed.lease.token).digest("hex"));
  assert.equal(JSON.stringify(state).includes(claimed.lease.token), false);
  assert.equal(readAtomicLifecycle(file).then(result => result.integrity.valid), true);
}));

test("RC-171 concurrent workers cannot claim the same approved job", async () => sandbox(async file => {
  const { jobId, digest } = await approvedJob(file);
  const results = await Promise.allSettled(Array.from({ length: 12 }, (_, i) =>
    claimExecutionLease({ storeFile: file, jobId, digest, runnerId: "worker-" + i, leaseTtlMs: 30_000 })));
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected" && result.reason.message === "worker_lease_active").length, 11);
  const lifecycle = await readAtomicLifecycle(file);
  assert.equal(lifecycle.integrity.valid, true);
  assert.equal(lifecycle.jobs[0].state, "prepared");
}));

test("RC-171 expired prepared lease can be reclaimed with a new one-use token", async () => sandbox(async file => {
  const { jobId, digest } = await approvedJob(file);
  const first = await claimExecutionLease({ storeFile: file, jobId, digest, runnerId: "worker-a", leaseTtlMs: 1000 });
  await new Promise(resolve => setTimeout(resolve, 1100));
  const second = await claimExecutionLease({ storeFile: file, jobId, digest, runnerId: "worker-b", leaseTtlMs: 30_000 });
  assert.notEqual(first.lease.leaseId, second.lease.leaseId);
  assert.notEqual(first.lease.token, second.lease.token);
  const lifecycle = await readAtomicLifecycle(file);
  assert.equal(lifecycle.integrity.valid, true);
  assert.equal(lifecycle.jobs[0].state, "prepared");
  assert.equal(lifecycle.integrity.leases[jobId].runnerId, "worker-b");
}));

test("RC-171 lifecycle read detects worker lease tampering", async () => sandbox(async file => {
  const { jobId, digest } = await approvedJob(file);
  await claimExecutionLease({ storeFile: file, jobId, digest, runnerId: "worker-a", leaseTtlMs: 30_000 });
  await transactState(file, state => { state.lifecycleJobs[0].executionLease.tokenHash = "0".repeat(64); });
  const lifecycle = await readAtomicLifecycle(file);
  assert.equal(lifecycle.integrity.valid, false);
  assert.equal(lifecycle.integrity.reason, "execution_lease_audit_mismatch");
}));

test("RC-171 generic lifecycle transitions cannot bypass the worker lease gate", async () => sandbox(async file => {
  const { jobId } = await approvedJob(file);
  await assert.rejects(() => transitionLifecycleJobAtomic(file, { jobId, to: "prepared", actor: "manual" }), /runner_lease_required/);
  const lifecycle = await readAtomicLifecycle(file);
  assert.equal(lifecycle.integrity.valid, true);
  assert.equal(lifecycle.jobs[0].state, "approved");
}));

test("RC-171 unapproved jobs cannot be claimed by the worker", async () => sandbox(async file => {
  const digest = digestLifecyclePlan(plan);
  const jobId = digest.slice(0, 32);
  await createLifecycleJobAtomic(file, { jobId, digest, plan, actor: "planner-test" });
  await assert.rejects(() => claimExecutionLease({ storeFile: file, jobId, digest, runnerId: "worker-a", leaseTtlMs: 30_000 }), /worker_job_not_approved/);
  const lifecycle = await readAtomicLifecycle(file);
  assert.equal(lifecycle.integrity.valid, true);
  assert.equal(lifecycle.jobs[0].state, "pending");
}));

test("RC-171 lease claim does not enable command execution", async () => sandbox(async file => {
  const { jobId, digest } = await approvedJob(file);
  const claimed = await claimExecutionLease({ storeFile: file, jobId, digest, runnerId: "worker-a", leaseTtlMs: 30_000 });
  assert.equal(claimed.execution, "not_started");
  assert.throws(() => startExecution(claimed), /rc7_execution_disabled/);
}));
