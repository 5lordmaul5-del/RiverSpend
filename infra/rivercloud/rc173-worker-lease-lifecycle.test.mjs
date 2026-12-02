import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  createLifecycleJobAtomic, digestLifecyclePlan, storeApprovalForLifecycleAtomic,
  consumeApprovalAndTransitionAtomic, readAtomicLifecycle
} from "./rc17-atomic-lifecycle.mjs";
import {
  claimExecutionLease, markExecutionRunning, renewExecutionLease, finishExecutionLease, startExecution
} from "./rc7-worker.mjs";

const plan = Object.freeze({
  projectId:"riverspend", repository:"5lordmaul5-del/RiverSpend", branch:"main",
  commit:"a".repeat(40), target:"staging", status:"planned_not_queued", profile:"node-tests"
});
const tokenId="b".repeat(64);
async function sandbox(run) {
  const root=await mkdtemp(path.join(os.tmpdir(),"rc173-worker-"));
  const file=path.join(root,"lifecycle.json");
  try { await run(file); } finally { await rm(root,{recursive:true,force:true}); }
}
async function approvedJob(file, leaseTtlMs=30000) {
  const digest=digestLifecyclePlan(plan), jobId=digest.slice(0,32);
  await createLifecycleJobAtomic(file,{jobId,digest,plan,actor:"planner-test"});
  const binding={jobId,projectId:plan.projectId,profile:plan.profile,target:plan.target,commit:plan.commit,digest};
  await storeApprovalForLifecycleAtomic(file,{
    tokenId,jobId,binding,expiresAt:Date.now()+60000,nonce:"c".repeat(64),
    approver:"d".repeat(64),approverRoles:["admin"]
  });
  await consumeApprovalAndTransitionAtomic(file,{
    tokenId,binding,consumerActorRef:"e".repeat(64),consumerRoles:["operator"],verifyApproval:()=>true
  });
  return claimExecutionLease({storeFile:file,jobId,digest,runnerId:"worker-a",leaseTtlMs});
}
test("RC-173 valid lease moves prepared to running without executing commands",async()=>sandbox(async file=>{
  const claimed=await approvedJob(file);
  const started=await markExecutionRunning({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease});
  assert.equal(started.state,"running");
  assert.equal(started.execution,"not_started");
  assert.throws(()=>startExecution(claimed),/rc7_execution_disabled/);
  const state=await readAtomicLifecycle(file);
  assert.equal(state.integrity.valid,true);
  assert.equal(state.jobs[0].state,"running");
  assert.equal(state.integrity.leases[claimed.job.id].status,"running");
}));
test("RC-173 invalid token and wrong runner cannot start a lease",async()=>sandbox(async file=>{
  const claimed=await approvedJob(file);
  await assert.rejects(()=>markExecutionRunning({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:{...claimed.lease,token:"f".repeat(64)}}),/worker_lease_invalid/);
  await assert.rejects(()=>markExecutionRunning({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-b",lease:claimed.lease}),/worker_lease_state_mismatch/);
  const state=await readAtomicLifecycle(file);
  assert.equal(state.integrity.valid,true);
  assert.equal(state.jobs[0].state,"prepared");
}));
test("RC-173 renewal invalidates stale expiry and permits authenticated completion",async()=>sandbox(async file=>{
  const claimed=await approvedJob(file,1000);
  const started=await markExecutionRunning({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease});
  assert.equal(started.state,"running");
  const renewed=await renewExecutionLease({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease,leaseTtlMs:30000});
  assert.ok(renewed.lease.expiresAt>claimed.lease.expiresAt);
  await assert.rejects(()=>finishExecutionLease({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease,outcome:"completed",resultDigest:"1".repeat(64)}),/worker_lease_stale/);
  const finished=await finishExecutionLease({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:renewed.lease,outcome:"completed",resultDigest:"1".repeat(64)});
  assert.equal(finished.state,"completed");
  const state=await readAtomicLifecycle(file);
  assert.equal(state.integrity.valid,true);
  assert.equal(state.jobs[0].state,"completed");
}));
test("RC-173 expired lease cannot start",async()=>sandbox(async file=>{
  const claimed=await approvedJob(file,1000);
  await new Promise(resolve=>setTimeout(resolve,1100));
  await assert.rejects(()=>markExecutionRunning({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease}),/worker_lease_expired/);
  const state=await readAtomicLifecycle(file);
  assert.equal(state.integrity.valid,true);
  assert.equal(state.jobs[0].state,"prepared");
}));
test("RC-173 failed execution is finalized atomically with no result payload",async()=>sandbox(async file=>{
  const claimed=await approvedJob(file);
  await markExecutionRunning({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease});
  const failed=await finishExecutionLease({storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease,outcome:"failed",resultDigest:null});
  assert.equal(failed.state,"failed");
  const state=await readAtomicLifecycle(file);
  assert.equal(state.integrity.valid,true);
  assert.equal(state.jobs[0].state,"failed");
}));
test("RC-173 concurrent start consumes a prepared lease exactly once",async()=>sandbox(async file=>{
  const claimed=await approvedJob(file);
  const args={storeFile:file,jobId:claimed.job.id,digest:claimed.job.digest,runnerId:"worker-a",lease:claimed.lease};
  const results=await Promise.allSettled([markExecutionRunning(args),markExecutionRunning(args)]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(results.filter(r=>r.status==="rejected").length,1);
  const state=await readAtomicLifecycle(file);
  assert.equal(state.integrity.valid,true);
  assert.equal(state.jobs[0].state,"running");
}));
