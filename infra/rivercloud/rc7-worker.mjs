// RC-7 runtime adapter scaffold. It only produces a reviewable execution envelope.
// No checkout, shell, container, network, or build execution is performed.
import { validateWorkerJob } from "./worker-spec.mjs";
import { claimApprovedLifecycleJobAtomic, startLifecycleJobAtomic, renewLifecycleJobLeaseAtomic, finishLifecycleJobAtomic, readAtomicLifecycle } from "./rc17-atomic-lifecycle.mjs";
import { isActorRevoked } from "./queue.mjs";
import { runSandboxJob, calculateWorkspaceDigest } from "./worker-sandbox.mjs";
import { exactDataObject } from "./engine.mjs";
import { createHash, createHmac } from "node:crypto";
import { createOidcTokenVerifier } from "./oidc-jwt.mjs";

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


function supervisorRequest(input) {
 const required=["storeFile","jobId","digest","identityToken","workspace"];
 const optional=["leaseTtlMs","heartbeatIntervalMs","signal"];
 try {
  if(!input||typeof input!=="object"||Array.isArray(input)||
     (Object.getPrototypeOf(input)!==Object.prototype&&Object.getPrototypeOf(input)!==null)||
     Object.getOwnPropertySymbols(input).length)return null;
  const keys=Reflect.ownKeys(input),allowed=[...required,...optional];
  if(keys.length<required.length||keys.length>allowed.length||
     keys.some(key=>typeof key!=="string"||!allowed.includes(key))||
     required.some(key=>!keys.includes(key)))return null;
  const out=Object.create(null);
  for(const key of keys){
   const descriptor=Object.getOwnPropertyDescriptor(input,key);
   if(!descriptor||!descriptor.enumerable||!Object.hasOwn(descriptor,"value"))return null;
   out[key]=descriptor.value;
  }
  return out;
 }catch{return null;}
}
function deriveWorkerActorRef(issuer,subject,secret) {
 return createHmac("sha256",secret).update("rivercloud-actor-v1\0").update(issuer).update("\0").update(subject).digest("hex");
}
function snapshotWorkerGroups(input) {
 try {
  if(!Array.isArray(input)||Object.getPrototypeOf(input)!==Array.prototype||
     Object.getOwnPropertySymbols(input).length||input.length<1||input.length>20)return null;
  const keys=Reflect.ownKeys(input);
  if(keys.length!==input.length+1||!keys.includes("length"))return null;
  const groups=[];
  for(let i=0;i<input.length;i++){
   const descriptor=Object.getOwnPropertyDescriptor(input,String(i));
   if(!descriptor||!descriptor.enumerable||!Object.hasOwn(descriptor,"value"))return null;
   const group=descriptor.value;
   if(typeof group!=="string"||!group.trim()||group.length>128||/[\r\n\0,]/.test(group))return null;
   groups.push(group);
  }
  if(new Set(groups).size!==groups.length)return null;
  return Object.freeze(groups);
 }catch{return null;}
}

export function snapshotOidcWorkerGroups(input) {
 try {
  if(!Array.isArray(input)||Object.getPrototypeOf(input)!==Array.prototype||
     Object.getOwnPropertySymbols(input).length||input.length<1||input.length>20)return null;
  const keys=Reflect.ownKeys(input);
  if(keys.length!==input.length+1||!keys.includes("length"))return null;
  const groups=[];
  for(let i=0;i<input.length;i++) {
   const descriptor=Object.getOwnPropertyDescriptor(input,String(i));
   if(!descriptor||!descriptor.enumerable||!Object.hasOwn(descriptor,"value"))return null;
   const group=descriptor.value;
   if(typeof group!=="string"||!group.trim()||group.length>128||/[\\r\\n\\0,]/.test(group))return null;
   groups.push(group);
  }
  if(new Set(groups).size!==groups.length)return null;
  return Object.freeze(groups);
 } catch { return null; }
}

export function createOidcWorkerIdentityVerifier(config={}) {
 const required=["issuer","audience","actorPseudonymSecret","workerGroups"];
 const optional=["groupsClaim","fetchImpl","now"];
 let options=null;
 try {
  if(config&&typeof config==="object"&&!Array.isArray(config)&&
     (Object.getPrototypeOf(config)===Object.prototype||Object.getPrototypeOf(config)===null)&&
     Object.getOwnPropertySymbols(config).length===0) {
   const keys=Reflect.ownKeys(config);
   if(required.every(key=>keys.includes(key))&&keys.every(key=>typeof key==="string"&&[...required,...optional].includes(key))) {
    const snapshot=Object.create(null);
    let valid=true;
    for(const key of keys) {
     const descriptor=Object.getOwnPropertyDescriptor(config,key);
     if(!descriptor||!descriptor.enumerable||!Object.hasOwn(descriptor,"value")) { valid=false; break; }
     snapshot[key]=descriptor.value;
    }
    if(valid) options=snapshot;
   }
  }
 } catch { options=null; }
 const workerGroups=options?snapshotWorkerGroups(options.workerGroups):null;
 if(!options||typeof options.issuer!=="string"||typeof options.audience!=="string"||
    typeof options.actorPseudonymSecret!=="string"||options.actorPseudonymSecret.length<32||
    options.actorPseudonymSecret.startsWith("CHANGE_ME")||!workerGroups||
    (options.groupsClaim!==undefined&&(typeof options.groupsClaim!=="string"||!/^[A-Za-z0-9_]{1,64}$/.test(options.groupsClaim)))) {
  throw new Error("worker_oidc_config_invalid");
 }
 const groupsClaim=options.groupsClaim??"groups";
 const allowedGroups=new Set(workerGroups);
 const verifyToken=createOidcTokenVerifier({
  issuer:options.issuer,audience:options.audience,
  ...(options.fetchImpl?{fetchImpl:options.fetchImpl}:{}),
  ...(options.now?{now:options.now}:{})
 });
 return async function verifyWorkerIdentity(token) {
  let claims;
  try { claims=await verifyToken(token); } catch { throw new Error("worker_identity_invalid"); }
  const groups=snapshotOidcWorkerGroups(claims[groupsClaim]);
  if(!groups||!groups.some(group=>allowedGroups.has(group))) throw new Error("worker_identity_invalid");
  const actorRef=deriveWorkerActorRef(claims.iss,claims.sub,options.actorPseudonymSecret);
  return Object.freeze({
   actorRef,issuer:claims.iss,subject:claims.sub,roles:Object.freeze(["worker"]),
   expiresAtMs:claims.exp*1000
  });
 };
}

export function createOidcWorkerSupervisor(config={}) {
 const required=["image","revocationFile","actorPseudonymSecret","issuer","audience","workerGroups","verifyWorkspace"];
 const optional=["groupsClaim","fetchImpl","now"];
 let options=null;
 try {
  if(config&&typeof config==="object"&&!Array.isArray(config)&&
     (Object.getPrototypeOf(config)===Object.prototype||Object.getPrototypeOf(config)===null)&&
     Object.getOwnPropertySymbols(config).length===0) {
   const keys=Reflect.ownKeys(config),allowed=[...required,...optional];
   if(required.every(key=>keys.includes(key))&&keys.every(key=>typeof key==="string"&&allowed.includes(key))) {
    const snapshot=Object.create(null);let valid=true;
    for(const key of keys) {
     const descriptor=Object.getOwnPropertyDescriptor(config,key);
     if(!descriptor||!descriptor.enumerable||!Object.hasOwn(descriptor,"value")){valid=false;break;}
     snapshot[key]=descriptor.value;
    }
    if(valid)options=snapshot;
   }
  }
 }catch{options=null;}
 if(!options||typeof options.image!=="string"||!/^sha256:[a-f0-9]{64}$/.test(options.image)||
    typeof options.revocationFile!=="string"||!options.revocationFile||
    typeof options.actorPseudonymSecret!=="string"||options.actorPseudonymSecret.length<32||
    options.actorPseudonymSecret.startsWith("CHANGE_ME")||typeof options.verifyWorkspace!=="function") {
  throw new Error("worker_oidc_supervisor_config_invalid");
 }
 const verifyWorkerIdentity=createOidcWorkerIdentityVerifier({
  issuer:options.issuer,audience:options.audience,
  actorPseudonymSecret:options.actorPseudonymSecret,workerGroups:options.workerGroups,
  ...(options.groupsClaim!==undefined?{groupsClaim:options.groupsClaim}:{}),
  ...(options.fetchImpl!==undefined?{fetchImpl:options.fetchImpl}:{}),
  ...(options.now!==undefined?{now:options.now}:{})
 });
 return createWorkerSupervisor({
  image:options.image,revocationFile:options.revocationFile,
  actorPseudonymSecret:options.actorPseudonymSecret,
  verifyWorkerIdentity,verifyWorkspace:options.verifyWorkspace
 });
}

function workerIdentitySnapshot(input,secret) {
 const actor=exactDataObject(input,["actorRef","issuer","subject","roles","expiresAtMs"]);
 if(!actor||typeof actor.actorRef!=="string"||!/^[a-f0-9]{64}$/.test(actor.actorRef)||
    typeof actor.issuer!=="string"||typeof actor.subject!=="string"||
    !actor.subject.trim()||actor.subject.length>256||/[\u0000-\u001f\u007f]/.test(actor.subject)||
    !Number.isSafeInteger(actor.expiresAtMs))return null;
 let issuer;
 try{issuer=new URL(actor.issuer);}catch{return null;}
 if(issuer.protocol!=="https:"||!issuer.hostname||issuer.username||issuer.password||issuer.search||issuer.hash)return null;
 const roles=actor.roles;
 if(!Array.isArray(roles)||Object.getPrototypeOf(roles)!==Array.prototype||
    Object.getOwnPropertySymbols(roles).length)return null;
 const roleKeys=Reflect.ownKeys(roles),role=Object.getOwnPropertyDescriptor(roles,"0");
 if(roles.length!==1||roleKeys.length!==2||!roleKeys.includes("0")||!roleKeys.includes("length")||
    !role||!role.enumerable||!Object.hasOwn(role,"value")||role.value!=="worker")return null;
 if(actor.actorRef!==deriveWorkerActorRef(actor.issuer,actor.subject,secret))return null;
 return Object.freeze({actorRef:actor.actorRef,issuer:actor.issuer,subject:actor.subject,
  roles:Object.freeze(["worker"]),expiresAtMs:actor.expiresAtMs});
}
function supervisorPlan(job) {
 const plan=exactDataObject(job?.plan,["projectId","repository","branch","commit","target","status","profile"]);
 if(!plan||plan.projectId!=="riverspend"||plan.repository!=="5lordmaul5-del/RiverSpend"||
    plan.branch!=="main"||!/^[a-f0-9]{40}$/.test(String(plan.commit??""))||
    plan.target!=="staging"||plan.status!=="planned_not_queued")return null;
 let validated;
 try{validated=validateWorkerJob({commit:plan.commit,target:plan.target,profile:plan.profile});}
 catch{return null;}
 if(validated.repository!==plan.repository||validated.branch!==plan.branch||
    validated.projectId!==plan.projectId||validated.target!==plan.target||
    validated.commit!==plan.commit||validated.profile!==plan.profile)return null;
 return Object.freeze({...plan});
}
function waitForSupervisorHeartbeat(ms,signal) {
 return new Promise(resolve=>{
  if(signal.aborted)return resolve();
  const done=()=>{clearTimeout(timer);signal.removeEventListener("abort",done);resolve();};
  const timer=setTimeout(done,ms);
  signal.addEventListener("abort",done,{once:true});
 });
}

export function createWorkerSupervisor(config={}) {
 const options=exactDataObject(config,["image","revocationFile","actorPseudonymSecret","verifyWorkerIdentity","verifyWorkspace"]);
 if(!options||typeof options.image!=="string"||!/^sha256:[a-f0-9]{64}$/.test(options.image)||
    typeof options.revocationFile!=="string"||!options.revocationFile||
    typeof options.actorPseudonymSecret!=="string"||options.actorPseudonymSecret.length<32||options.actorPseudonymSecret.startsWith("CHANGE_ME")||
    typeof options.verifyWorkerIdentity!=="function"||typeof options.verifyWorkspace!=="function") {
  throw new Error("worker_supervisor_config_invalid");
 }
 const {image,revocationFile,actorPseudonymSecret,verifyWorkerIdentity,verifyWorkspace}=options;
 return async function startApprovedExecution(input={}) {
  const request=supervisorRequest(input);
  if(!request||typeof request.storeFile!=="string"||!request.storeFile||
     typeof request.jobId!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(request.jobId)||
     typeof request.digest!=="string"||!/^[a-f0-9]{64}$/.test(request.digest)||
     typeof request.identityToken!=="string"||!request.identityToken||
     request.identityToken.length>16384||/[\s,]/.test(request.identityToken)||
     typeof request.workspace!=="string"||!request.workspace||request.workspace.length>4096) {
   throw new Error("worker_supervisor_request_invalid");
  }
  const leaseTtlMs=request.leaseTtlMs??30000;
  const heartbeatIntervalMs=request.heartbeatIntervalMs??Math.min(1000,Math.floor(leaseTtlMs/3));
  const callerSignal=request.signal;
  if(!Number.isSafeInteger(leaseTtlMs)||leaseTtlMs<1000||leaseTtlMs>300000||
     !Number.isSafeInteger(heartbeatIntervalMs)||heartbeatIntervalMs<50||
     heartbeatIntervalMs>Math.floor(leaseTtlMs/3)||
     (callerSignal!==undefined&&!(callerSignal instanceof AbortSignal))) {
   throw new Error("worker_supervisor_limits_invalid");
  }
  if(callerSignal?.aborted)throw new Error("worker_execution_aborted:before_claim");

  let rawIdentity;
  try{rawIdentity=await verifyWorkerIdentity(request.identityToken);}
  catch{throw new Error("worker_identity_invalid");}
  const actor=workerIdentitySnapshot(rawIdentity,actorPseudonymSecret);
  if(!actor)throw new Error("worker_identity_invalid");
  const planWindow=300000+5000;
  if(actor.expiresAtMs<=Date.now()+planWindow)throw new Error("worker_identity_expiring");
  let revoked;
  try{revoked=await isActorRevoked(revocationFile,actor.actorRef);}
  catch{throw new Error("worker_revocation_unavailable");}
  if(revoked!==false)throw new Error("worker_actor_revoked");

  const lifecycle=await readAtomicLifecycle(request.storeFile);
  if(!lifecycle.integrity?.valid)throw new Error("worker_lifecycle_integrity_failure");
  const job=lifecycle.jobs.find(item=>item.id===request.jobId);
  if(!job||job.digest!==request.digest||!["approved","prepared"].includes(job.state)) {
   throw new Error("worker_job_not_approved");
  }
  const plan=supervisorPlan(job);
  if(!plan)throw new Error("worker_plan_not_allowlisted");
  let attestation;
  try {
   attestation=exactDataObject(await verifyWorkspace({
    workspace:request.workspace,repository:plan.repository,branch:plan.branch,commit:plan.commit
   }),["verified","repository","branch","commit","workspaceDigest"]);
  }catch{throw new Error("worker_workspace_attestation_failed");}
  if(!attestation||attestation.verified!==true||attestation.repository!==plan.repository||
     attestation.branch!==plan.branch||attestation.commit!==plan.commit||
     typeof attestation.workspaceDigest!=="string"||!/^[a-f0-9]{64}$/.test(attestation.workspaceDigest)) {
   throw new Error("worker_workspace_attestation_failed");
  }
  let actualWorkspaceDigest;
  try { actualWorkspaceDigest=await calculateWorkspaceDigest(request.workspace); }
  catch { throw new Error("worker_workspace_attestation_failed"); }
  if(actualWorkspaceDigest!==attestation.workspaceDigest) {
   throw new Error("worker_workspace_attestation_failed");
  }
  if(callerSignal?.aborted)throw new Error("worker_execution_aborted:before_claim");

  const claimed=await claimExecutionLease({
   storeFile:request.storeFile,jobId:request.jobId,digest:request.digest,
   runnerId:actor.actorRef,leaseTtlMs
  });
  let currentLease=claimed.lease;
  if(callerSignal?.aborted)throw new Error("worker_execution_aborted:before_start");
  let revokedAfterClaim;
  try{revokedAfterClaim=await isActorRevoked(revocationFile,actor.actorRef);}
  catch{throw new Error("worker_revocation_unavailable");}
  if(revokedAfterClaim!==false)throw new Error("worker_actor_revoked");
  await markExecutionRunning({
   storeFile:request.storeFile,jobId:request.jobId,digest:request.digest,
   runnerId:actor.actorRef,lease:currentLease
  });
  const initialRenewal=await renewExecutionLease({
   storeFile:request.storeFile,jobId:request.jobId,digest:request.digest,
   runnerId:actor.actorRef,lease:currentLease,leaseTtlMs
  });
  currentLease=initialRenewal.lease;

  const executionAbort=new AbortController();
  const heartbeatStop=new AbortController();
  const abortFromCaller=()=>executionAbort.abort();
  if(callerSignal){
   if(callerSignal.aborted)executionAbort.abort();
   else callerSignal.addEventListener("abort",abortFromCaller,{once:true});
  }
  let heartbeatError=null;
  const heartbeatTask=(async()=>{
   while(!heartbeatStop.signal.aborted){
    await waitForSupervisorHeartbeat(heartbeatIntervalMs,heartbeatStop.signal);
    if(heartbeatStop.signal.aborted)break;
    try{
     if(actor.expiresAtMs<=Date.now())throw new Error("worker_identity_expired");
     const nowRevoked=await isActorRevoked(revocationFile,actor.actorRef);
     if(nowRevoked!==false)throw new Error("worker_actor_revoked");
     const renewed=await renewExecutionLease({
      storeFile:request.storeFile,jobId:request.jobId,digest:request.digest,
      runnerId:actor.actorRef,lease:currentLease,leaseTtlMs
     });
     currentLease=renewed.lease;
    }catch(error){
     heartbeatError=error;
     executionAbort.abort();
     break;
    }
   }
  })();

  let sandboxResult=null,sandboxError=null;
  try{
   sandboxResult=await runSandboxJob({
    image,workspace:request.workspace,profile:plan.profile,
    expectedWorkspaceDigest:attestation.workspaceDigest,signal:executionAbort.signal
   });
  }catch(error){sandboxError=error;}
  finally{
   heartbeatStop.abort();
   await heartbeatTask;
   if(callerSignal)callerSignal.removeEventListener("abort",abortFromCaller);
  }
  if(heartbeatError)throw new Error("worker_lease_lost");
  if(sandboxError){
   if(/cleanup_failed|cleanup_unverified/.test(String(sandboxError.message))) {
    throw new Error("worker_cleanup_unverified");
   }
   const failed=await finishExecutionLease({
    storeFile:request.storeFile,jobId:request.jobId,digest:request.digest,
    runnerId:actor.actorRef,lease:currentLease,outcome:"failed",resultDigest:null
   });
   return Object.freeze({jobId:failed.jobId,state:failed.state,execution:"failed",
    runnerId:actor.actorRef,actorRef:actor.actorRef,workspaceDigest:attestation.workspaceDigest,
    error:"worker_sandbox_failed"});
  }
  if(!sandboxResult||typeof sandboxResult.ok!=="boolean"||
     sandboxResult.workspaceDigest!==attestation.workspaceDigest||
     typeof sandboxResult.outputDigest!=="string"||!/^[a-f0-9]{64}$/.test(sandboxResult.outputDigest)) {
   throw new Error("worker_sandbox_result_invalid");
  }
  const resultDigest=createHash("sha256")
   .update("rivercloud-worker-result-v1\0")
   .update(attestation.workspaceDigest)
   .update("\0")
   .update(sandboxResult.outputDigest)
   .digest("hex");
  const outcome=sandboxResult.ok?"completed":"failed";
  const finished=await finishExecutionLease({
   storeFile:request.storeFile,jobId:request.jobId,digest:request.digest,
   runnerId:actor.actorRef,lease:currentLease,outcome,resultDigest
  });
  return Object.freeze({
   jobId:finished.jobId,state:finished.state,execution:finished.state,
   runnerId:actor.actorRef,actorRef:actor.actorRef,
   workspaceDigest:attestation.workspaceDigest,resultDigest,
   sandbox:Object.freeze({
    ok:sandboxResult.ok,exitCode:sandboxResult.exitCode,timedOut:sandboxResult.timedOut,
    aborted:sandboxResult.aborted,outputBytes:sandboxResult.outputBytes,
    outputTruncated:sandboxResult.outputTruncated,durationMs:sandboxResult.durationMs
   })
  });
 };
}
