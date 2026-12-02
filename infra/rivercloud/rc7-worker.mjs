// RC-7 runtime adapter scaffold. It only produces a reviewable execution envelope.
// No checkout, shell, container, network, or build execution is performed.
import { validateWorkerJob } from "./worker-spec.mjs";
import { claimApprovedLifecycleJobAtomic, startLifecycleJobAtomic, renewLifecycleJobLeaseAtomic, finishLifecycleJobAtomic } from "./rc17-atomic-lifecycle.mjs";
import { exactDataObject } from "./engine.mjs";
import { createHash } from "node:crypto";

export function makeExecutionEnvelope(input){
 const job=validateWorkerJob(input);
 const envelope={job,workerMode:"disabled",execution:"not_started",isolationRequired:["ephemeral_workspace","non_root","no_host_mounts","no_docker_socket","network_egress_allowlist","cpu_memory_time_limits"],approvalRequired:true,createdAt:new Date().toISOString()};
 const digest=createHash("sha256").update(JSON.stringify(envelope)).digest("hex");
 return Object.freeze({...envelope,envelopeDigest:digest});
}
export function startExecution(_envelope){
 throw new Error("rc7_execution_disabled: runtime isolation adapter, approvals and audit integration not implemented");
}


function leaseMutationInput({storeFile,jobId,digest,runnerId,lease}={}) {
 const proof=exactDataObject(lease,["runnerId","leaseId","token","expiresAt"]);
 if(!storeFile||typeof storeFile!=="string"||!proof||proof.runnerId!==runnerId||
    typeof proof.leaseId!=="string"||!/^[a-f0-9]{32}$/.test(proof.leaseId)||
    typeof proof.token!=="string"||!/^[a-f0-9]{64}$/.test(proof.token)||
    !Number.isSafeInteger(proof.expiresAt)) throw new Error("invalid_worker_lease_proof");
 return {input:{jobId,digest,runnerId,leaseId:proof.leaseId,token:proof.token,expectedExpiresAt:proof.expiresAt},proof};
}
export async function markExecutionRunning(args={}) {
 const {input,proof}=leaseMutationInput(args);
 const result=await startLifecycleJobAtomic(args.storeFile,input);
 return Object.freeze({...result,execution:"not_started",lease:Object.freeze({...proof})});
}
export async function renewExecutionLease(args={}) {
 const {input,proof}=leaseMutationInput(args);
 const renewed=await renewLifecycleJobLeaseAtomic(args.storeFile,{...input,leaseTtlMs:args.leaseTtlMs??30000});
 return Object.freeze({...renewed,execution:"not_started",lease:Object.freeze({...proof,expiresAt:renewed.leaseExpiresAt})});
}
export async function finishExecutionLease(args={}) {
 const {input}=leaseMutationInput(args);
 return finishLifecycleJobAtomic(args.storeFile,{...input,outcome:args.outcome,resultDigest:args.resultDigest??null});
}

export async function claimExecutionLease({storeFile,jobId,digest,runnerId,leaseTtlMs=30000}={}) {
 const claimed=await claimApprovedLifecycleJobAtomic(storeFile,{jobId,digest,runnerId,leaseTtlMs});
 const job=validateWorkerJob({commit:claimed.job.plan.commit,target:claimed.job.plan.target,profile:claimed.job.plan.profile});
 const lease=Object.freeze({...claimed.lease});
 const envelope={job,jobId:claimed.job.id,digest:claimed.job.digest,workerMode:"lease_only",execution:"not_started",approvalRequired:true,lease};
 const envelopeDigest=createHash("sha256").update(JSON.stringify({jobId:envelope.jobId,digest:envelope.digest,job,workerMode:envelope.workerMode,execution:envelope.execution,runnerId:lease.runnerId,leaseId:lease.leaseId,expiresAt:lease.expiresAt})).digest("hex");
 return Object.freeze({...envelope,envelopeDigest});
}
