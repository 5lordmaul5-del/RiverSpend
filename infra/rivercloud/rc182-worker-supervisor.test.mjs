import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, chmod, rm, readFile } from "node:fs/promises";
import { createHmac, generateKeyPairSync, sign as signJwt } from "node:crypto";
import os from "node:os";
import path from "node:path";
import {
  createLifecycleJobAtomic, digestLifecyclePlan, storeApprovalForLifecycleAtomic,
  consumeApprovalAndTransitionAtomic, readAtomicLifecycle
} from "./rc17-atomic-lifecycle.mjs";
import { transactState } from "./rc11-state.mjs";
import { createWorkerSupervisor, createOidcWorkerIdentityVerifier } from "./rc7-worker.mjs";
import { calculateWorkspaceDigest } from "./worker-sandbox.mjs";
import { validateWorkerJob } from "./worker-spec.mjs";

const actorPseudonymSecret = "test-only-worker-pseudonym-key-32-bytes";
const issuer = "https://issuer.example.test";
const subject = "worker-1";
const actorRef = createHmac("sha256",actorPseudonymSecret).update("rivercloud-actor-v1\0").update(issuer).update("\0").update(subject).digest("hex");
const image = "sha256:" + "a".repeat(64);
const imageId = "sha256:" + "a".repeat(64);
const plan = Object.freeze({
  projectId:"riverspend",repository:"5lordmaul5-del/RiverSpend",branch:"main",
  commit:"a".repeat(40),target:"staging",status:"planned_not_queued",profile:"node-tests"
});
const tokenId = "b".repeat(64);
const inspect = JSON.stringify([{
  Config:{User:"1000:1000",WorkingDir:"/workspace",Entrypoint:["node"],Cmd:["-e","setInterval(() => {}, 1000)"]},
  HostConfig:{
    NetworkMode:"none",IpcMode:"private",ReadonlyRootfs:true,Privileged:false,
    Memory:134217728,MemorySwap:134217728,NanoCpus:250000000,PidsLimit:64,ShmSize:16777216,
    CapDrop:["ALL"],SecurityOpt:["no-new-privileges:true"],
    Tmpfs:{
      "/workspace":"rw,noexec,nosuid,nodev,size=8m,mode=700,uid=1000,gid=1000",
      "/tmp":"rw,noexec,nosuid,nodev,size=16m,mode=700,uid=1000,gid=1000"
    },
    Binds:[],Mounts:[],Devices:[],DeviceRequests:[],
    Ulimits:[
      {Name:"nofile",Soft:256,Hard:256},
      {Name:"fsize",Soft:8388608,Hard:8388608},
      {Name:"core",Soft:0,Hard:0}
    ]
  },
  Mounts:[{Type:"tmpfs",Destination:"/workspace"},{Type:"tmpfs",Destination:"/tmp"}]
}]);

async function approvedJob(file, jobPlan=plan) {
  const digest=digestLifecyclePlan(jobPlan),jobId=digest.slice(0,32);
  await createLifecycleJobAtomic(file,{jobId,digest,plan:jobPlan,actor:"planner-test"});
  const binding={jobId,projectId:jobPlan.projectId,profile:jobPlan.profile,target:jobPlan.target,commit:jobPlan.commit,digest};
  await storeApprovalForLifecycleAtomic(file,{
    tokenId,jobId,binding,expiresAt:Date.now()+60000,nonce:"c".repeat(64),
    approver:"d".repeat(64),approverRoles:["admin"]
  });
  await consumeApprovalAndTransitionAtomic(file,{
    tokenId,binding,consumerActorRef:"e".repeat(64),consumerRoles:["operator"],verifyApproval:()=>true
  });
  return {jobId,digest};
}

async function fixture(t,{execDelay=false}={}) {
  const root=await mkdtemp(path.join(os.tmpdir(),"rc182-supervisor-"));
  const bin=path.join(root,"bin"),workspace=path.join(root,"workspace");
  await mkdir(bin,{mode:0o700});await mkdir(workspace,{mode:0o700});
  await writeFile(path.join(workspace,"index.mjs"),"export const value = 42;\n",{mode:0o600});
  await writeFile(path.join(workspace,"smoke.test.mjs"),
    "import test from 'node:test'; import assert from 'node:assert/strict'; import { value } from './index.mjs'; test('value',()=>assert.equal(value,42));\n",
    {mode:0o600});
  const calls=path.join(root,"calls.log");
  const script=[
    "#!/bin/sh",
    "printf '%s\\n' \"$*\" >> '"+calls+"'",
    "shift 2",
    "case \"$1\" in",
    " image) printf '%s\\n' '"+imageId+"' ;;",
    " create) printf '%s\\n' 'abcdef1234567890' ;;",
    " inspect) printf '%s\\n' '"+inspect.replace(/'/g,"'\\''")+"' ;;",
    " start) exit 0 ;;",
    " exec) if [ \"$2\" = \"-i\" ]; then cat >/dev/null; printf '%s\\n' 'workspace-ready'; exit 0; fi; "+(execDelay?"exec sleep 10; ":"")+"printf '%s\\n' 'sandbox-ok'; exit 0 ;;",
    " kill) exit 0 ;;",
    " rm) exit 0 ;;",
    " *) exit 91 ;;",
    "esac"
  ].join("\n")+"\n";
  const docker=path.join(bin,"docker");
  await writeFile(docker,script,{mode:0o700});await chmod(docker,0o700);
  const oldPath=process.env.PATH;process.env.PATH=bin+path.delimiter+oldPath;
  t.after(async()=>{process.env.PATH=oldPath;await rm(root,{recursive:true,force:true});});
  return {root,workspace,calls};
}

function makeSupervisor(revocationFile,{workspaceResult,roles=["worker"],identityPatch={}}={}) {
  return createWorkerSupervisor({
    image,revocationFile,actorPseudonymSecret,
    verifyWorkerIdentity:async token=>{
      assert.equal(token,"synthetic-worker-token");
      return {actorRef,issuer,subject,roles,expiresAtMs:Date.now()+600000,...identityPatch};
    },
    verifyWorkspace:async input=>workspaceResult??({
      verified:true,repository:input.repository,branch:input.branch,commit:input.commit,
      workspaceDigest:await calculateWorkspaceDigest(input.workspace)
    })
  });
}

async function initRevocationFile(file) { await transactState(file,()=>{}); }

test("supervisor executes an approved job only after identity, revocation and workspace checks",async t=>{
  const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  const {jobId,digest}=await approvedJob(lifecycleFile);
  const start=makeSupervisor(revocationFile);
  const result=await start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",
    workspace:f.workspace,leaseTtlMs:3000,heartbeatIntervalMs:500
  });
  assert.equal(result.state,"completed");
  assert.equal(result.execution,"completed");
  assert.equal(result.actorRef,actorRef);
  assert.match(result.resultDigest,/^[a-f0-9]{64}$/);
  const lifecycle=await readAtomicLifecycle(lifecycleFile);
  assert.equal(lifecycle.integrity.valid,true);
  assert.equal(lifecycle.jobs[0].state,"completed");
  assert.equal(lifecycle.integrity.leases[jobId].runnerId,actorRef);
  assert.equal((await readFile(f.calls,"utf8")).includes("rm -f"),true);
  assert.equal(JSON.stringify(lifecycle).includes("synthetic-worker-token"),false);
});

test("worker plan lifecycle status is distinct from normalized specification status",async t=>{
  const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  assert.equal(validateWorkerJob({commit:plan.commit,target:plan.target,profile:plan.profile}).status,"specification_only");
  const invalidPlan={...plan,status:"specification_only"};
  const {jobId,digest}=await approvedJob(lifecycleFile,invalidPlan);
  const start=makeSupervisor(revocationFile);
  await assert.rejects(()=>start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",workspace:f.workspace
  }),/worker_plan_not_allowlisted/);
  const lifecycle=await readAtomicLifecycle(lifecycleFile);
  assert.equal(lifecycle.integrity.valid,true);
  assert.equal(lifecycle.jobs[0].state,"approved");
  assert.equal(await readFile(f.calls,"utf8").catch(()=>""),"");
});

test("revoked worker cannot claim an approved job",async t=>{
  const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  const {jobId,digest}=await approvedJob(lifecycleFile);
  await transactState(revocationFile,state=>{state.revocations=[{actorRef,reason:"test-only"}];});
  const start=makeSupervisor(revocationFile);
  await assert.rejects(()=>start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",workspace:f.workspace
  }),/worker_actor_revoked/);
  const lifecycle=await readAtomicLifecycle(lifecycleFile);
  assert.equal(lifecycle.jobs[0].state,"approved");
  assert.equal(await readFile(f.calls,"utf8").catch(()=>"") ,"");
});

test("workspace attestation mismatch is rejected before the lease is claimed",async t=>{
  const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  const {jobId,digest}=await approvedJob(lifecycleFile);
  const wrong={verified:true,repository:plan.repository,branch:plan.branch,commit:"b".repeat(40),workspaceDigest:"c".repeat(64)};
  const start=makeSupervisor(revocationFile,{workspaceResult:wrong});
  await assert.rejects(()=>start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",workspace:f.workspace
  }),/worker_workspace_attestation_failed/);
  const lifecycle=await readAtomicLifecycle(lifecycleFile);
  assert.equal(lifecycle.jobs[0].state,"approved");
  assert.equal(await readFile(f.calls,"utf8").catch(()=>"") ,"");
});

test("worker role is mandatory and untrusted roles cannot claim jobs",async t=>{
  const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  const {jobId,digest}=await approvedJob(lifecycleFile);
  const start=makeSupervisor(revocationFile,{roles:["operator"]});
  await assert.rejects(()=>start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",workspace:f.workspace
  }),/worker_identity_invalid/);
  assert.equal((await readAtomicLifecycle(lifecycleFile)).jobs[0].state,"approved");
});

test("revocation during execution aborts the sandbox and prevents a completed state",async t=>{
  const f=await fixture(t,{execDelay:true}),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  const {jobId,digest}=await approvedJob(lifecycleFile);
  const start=makeSupervisor(revocationFile);
  const running=start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",
    workspace:f.workspace,leaseTtlMs:5000,heartbeatIntervalMs:1000
  });
  let calls="";
  const deadline=Date.now()+3000;
  while(Date.now()<deadline){
    calls=await readFile(f.calls,"utf8").catch(()=>"");
    if(calls.includes("exec --user 1000:1000"))break;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.match(calls,/exec --user 1000:1000/);
  await transactState(revocationFile,state=>{state.revocations=[{actorRef,reason:"revoked during run"}];});
  await assert.rejects(()=>running,/worker_lease_lost/);
  calls=await readFile(f.calls,"utf8");
  assert.match(calls,/rm -f/);
  const lifecycle=await readAtomicLifecycle(lifecycleFile);
  assert.equal(lifecycle.integrity.valid,true);
  assert.equal(lifecycle.jobs[0].state,"running");
});

test("supervisor refuses mutable image tags and missing trust adapters",()=>{
  assert.throws(()=>createWorkerSupervisor({
    image:"rivercloud-api:latest",revocationFile:"/tmp/revocations.json",
    verifyWorkerIdentity:async()=>({}),verifyWorkspace:async()=>true
  }),/worker_supervisor_config_invalid/);
  assert.throws(()=>createWorkerSupervisor({
    image,revocationFile:"/tmp/revocations.json",verifyWorkerIdentity:async()=>({})
  }),/worker_supervisor_config_invalid/);
});


test("revocation racing with workspace attestation is rechecked after lease claim",async t=>{
  const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  const {jobId,digest}=await approvedJob(lifecycleFile);
  const start=createWorkerSupervisor({
    image,revocationFile,actorPseudonymSecret,
    verifyWorkerIdentity:async()=>({
      actorRef,issuer,subject,
      roles:["worker"],expiresAtMs:Date.now()+600000
    }),
    verifyWorkspace:async input=>{
      await transactState(revocationFile,state=>{state.revocations=[{actorRef,reason:"race test"}];});
      return {verified:true,repository:input.repository,branch:input.branch,commit:input.commit,
        workspaceDigest:await calculateWorkspaceDigest(input.workspace)};
    }
  });
  await assert.rejects(()=>start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",workspace:f.workspace
  }),/worker_actor_revoked/);
  const lifecycle=await readAtomicLifecycle(lifecycleFile);
  assert.equal(lifecycle.integrity.valid,true);
  assert.equal(lifecycle.jobs[0].state,"prepared");
  assert.equal(await readFile(f.calls,"utf8").catch(()=>"") ,"");
});


test("workspace changed after checkout attestation is rejected before lease claim",async t=>{
  const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
  await initRevocationFile(revocationFile);
  const {jobId,digest}=await approvedJob(lifecycleFile);
  const start=createWorkerSupervisor({
    image,revocationFile,actorPseudonymSecret,
    verifyWorkerIdentity:async()=>({
      actorRef,issuer:"https://issuer.example.test",subject:"worker-1",
      roles:["worker"],expiresAtMs:Date.now()+600000
    }),
    verifyWorkspace:async input=>{
      const workspaceDigest=await calculateWorkspaceDigest(input.workspace);
      await writeFile(path.join(input.workspace,"index.mjs"),"export const value = 99;\n",{mode:0o600});
      return {verified:true,repository:input.repository,branch:input.branch,commit:input.commit,workspaceDigest};
    }
  });
  await assert.rejects(()=>start({
    storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",workspace:f.workspace
  }),/worker_workspace_attestation_failed/);
  const lifecycle=await readAtomicLifecycle(lifecycleFile);
  assert.equal(lifecycle.integrity.valid,true);
  assert.equal(lifecycle.jobs[0].state,"approved");
  assert.equal(await readFile(f.calls,"utf8").catch(()=>"") ,"");
});


test("worker actor reference is derived from verified issuer and subject",async t=>{
  for (const identityPatch of [
    {actorRef:"0".repeat(64)},
    {issuer:"https://attacker.example.test"},
    {subject:"different-worker"}
  ]) {
    const f=await fixture(t),lifecycleFile=path.join(f.root,"lifecycle.json"),revocationFile=path.join(f.root,"queue.json");
    await initRevocationFile(revocationFile);
    const {jobId,digest}=await approvedJob(lifecycleFile);
    const start=makeSupervisor(revocationFile,{identityPatch});
    await assert.rejects(()=>start({
      storeFile:lifecycleFile,jobId,digest,identityToken:"synthetic-worker-token",workspace:f.workspace
    }),/worker_identity_invalid/);
    const lifecycle=await readAtomicLifecycle(lifecycleFile);
    assert.equal(lifecycle.jobs[0].state,"approved");
    assert.equal(await readFile(f.calls,"utf8").catch(()=>"") ,"");
  }
});

test("worker supervisor requires a dedicated pseudonym secret",()=>{
  assert.throws(()=>createWorkerSupervisor({
    image,revocationFile:"/tmp/revocations.json",
    verifyWorkerIdentity:async()=>({}),verifyWorkspace:async()=>true
  }),/worker_supervisor_config_invalid/);
  assert.throws(()=>createWorkerSupervisor({
    image,revocationFile:"/tmp/revocations.json",actorPseudonymSecret:"CHANGE_ME",
    verifyWorkerIdentity:async()=>({}),verifyWorkspace:async()=>true
  }),/worker_supervisor_config_invalid/);
});


function signedWorkerToken({privateKey,kid,issuer,audience,groups,subject="worker-oidc-1",now=Date.now()}){
  const encode=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
  const header=encode({alg:"RS256",kid,typ:"JWT"});
  const payload=encode({iss:issuer,sub:subject,aud:audience,iat:Math.floor(now/1000)-1,exp:Math.floor(now/1000)+600,groups});
  const input=header+"."+payload;
  const signature=signJwt("RSA-SHA256",Buffer.from(input),privateKey).toString("base64url");
  return input+"."+signature;
}

test("OIDC worker verifier accepts only signed tokens carrying an authorized worker group",async()=>{
  const issuer="https://issuer.example.test",audience="rivercloud-worker";
  const {publicKey,privateKey}=generateKeyPairSync("rsa",{modulusLength:2048});
  const kid="worker-test-key";
  const publicJwk={...publicKey.export({format:"jwk"}),kid,use:"sig",alg:"RS256",key_ops:["verify"]};
  const fetchImpl=async url=>{
    const body=String(url).includes(".well-known")
      ?{issuer,jwks_uri:issuer+"/keys"}
      :{keys:[publicJwk]};
    return new Response(JSON.stringify(body),{status:200,headers:{"content-type":"application/json"}});
  };
  const secret="test-only-oidc-worker-pseudonym-secret";
  const verify=createOidcWorkerIdentityVerifier({
    issuer,audience,actorPseudonymSecret:secret,workerGroups:["RiverCloudWorkers"],
    fetchImpl,now:()=>Date.now()
  });
  const token=signedWorkerToken({privateKey,kid,issuer,audience,groups:["RiverCloudWorkers"]});
  const identity=await verify(token);
  assert.equal(identity.issuer,issuer);
  assert.equal(identity.subject,"worker-oidc-1");
  assert.deepEqual(identity.roles,["worker"]);
  assert.equal(identity.actorRef,createHmac("sha256",secret)
    .update("rivercloud-actor-v1\\0").update(issuer).update("\\0").update("worker-oidc-1").digest("hex"));
  await assert.rejects(()=>verify(signedWorkerToken({
    privateKey,kid,issuer,audience,groups:["RiverCloudViewers"]
  })),/worker_identity_invalid/);
});

test("OIDC worker verifier rejects malformed configuration before network access",()=>{
  assert.throws(()=>createOidcWorkerIdentityVerifier({
    issuer:"http://issuer.example.test",audience:"rivercloud-worker",
    actorPseudonymSecret:"test-only-oidc-worker-pseudonym-secret",
    workerGroups:["RiverCloudWorkers"],fetchImpl:async()=>{throw new Error("must_not_fetch");}
  }),/oidc_issuer_invalid/);
  assert.throws(()=>createOidcWorkerIdentityVerifier({
    issuer:"https://issuer.example.test",audience:"rivercloud-worker",
    actorPseudonymSecret:"CHANGE_ME",workerGroups:["RiverCloudWorkers"]
  }),/worker_oidc_config_invalid/);
});
