// RC-7 runtime adapter scaffold. It only produces a reviewable execution envelope.
// No checkout, shell, container, network, or build execution is performed.
import { validateWorkerJob } from "./worker-spec.mjs";
import { claimApprovedLifecycleJobAtomic } from "./rc17-atomic-lifecycle.mjs";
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

export async function claimExecutionLease({storeFile,jobId,digest,runnerId,leaseTtlMs=30000}={}) {
 const claimed=await claimApprovedLifecycleJobAtomic(storeFile,{jobId,digest,runnerId,leaseTtlMs});
 const job=validateWorkerJob({commit:claimed.job.plan.commit,target:claimed.job.plan.target,profile:claimed.job.plan.profile});
 const lease=Object.freeze({...claimed.lease});
 const envelope={job,workerMode:"lease_only",execution:"not_started",approvalRequired:true,lease};
 const envelopeDigest=createHash("sha256").update(JSON.stringify({job,workerMode:envelope.workerMode,execution:envelope.execution,runnerId:lease.runnerId,leaseId:lease.leaseId,expiresAt:lease.expiresAt})).digest("hex");
 return Object.freeze({...envelope,envelopeDigest});
}
