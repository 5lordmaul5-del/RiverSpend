import test from "node:test";
import assert from "node:assert/strict";
import { createOidcWorkerSupervisor, snapshotOidcWorkerGroups } from "./rc7-worker.mjs";

const actorPseudonymSecret="test-only-oidc-supervisor-secret-32-bytes";
const base={
 image:"sha256:"+"a".repeat(64),
 revocationFile:"/tmp/rivercloud-test-revocations.json",
 actorPseudonymSecret,
 issuer:"https://issuer.example.test",
 audience:"rivercloud-worker",
 workerGroups:["RiverCloudWorkers"],
 fetchImpl:async url=>{
  const body=String(url).includes(".well-known")
   ?{issuer:"https://issuer.example.test",jwks_uri:"https://issuer.example.test/keys"}
   :{keys:[]};
  return new Response(JSON.stringify(body),{status:200,headers:{"content-type":"application/json"}});
 },
 verifyWorkspace:async()=>{throw new Error("workspace_must_not_be_reached");}
};

test("OIDC supervisor binds JWT/JWKS verification and does not accept a caller verifier",()=>{
 assert.throws(()=>createOidcWorkerSupervisor({
  ...base,verifyWorkerIdentity:async()=>({actorRef:"0".repeat(64)})
 }),/worker_oidc_supervisor_config_invalid/);
});

test("OIDC supervisor rejects malformed bearer tokens before lifecycle or workspace access",async()=>{
 const start=createOidcWorkerSupervisor(base);
 await assert.rejects(()=>start({
  storeFile:"/tmp/nonexistent-rivercloud-lifecycle.json",
  jobId:"job_test",digest:"b".repeat(64),
  identityToken:"not-a-jwt",workspace:"/tmp/nonexistent-rivercloud-workspace"
 }),/worker_identity_invalid/);
});

test("OIDC supervisor rejects accessor configuration without invoking getters",()=>{
 let getterCalls=0;
 const config={...base};
 Object.defineProperty(config,"issuer",{enumerable:true,get(){getterCalls++;return base.issuer;}});
 assert.throws(()=>createOidcWorkerSupervisor(config),/worker_oidc_supervisor_config_invalid/);
 assert.equal(getterCalls,0);
});

test("OIDC supervisor rejects accessor and sparse worker-group arrays without invoking accessors",()=>{
 let getterCalls=0;
 const groups=["RiverCloudWorkers"];
 Object.defineProperty(groups,"0",{enumerable:true,configurable:true,get(){getterCalls++;return "RiverCloudWorkers";}});
 assert.throws(()=>createOidcWorkerSupervisor({...base,workerGroups:groups}),/worker_oidc_config_invalid/);
 assert.equal(getterCalls,0);
 const sparse=new Array(1);
 assert.throws(()=>createOidcWorkerSupervisor({...base,workerGroups:sparse}),/worker_oidc_config_invalid/);
});

test("OIDC claim groups are snapshotted without invoking accessors",()=>{
 let getterCalls=0;
 const hostile=["RiverCloudWorkers"];
 Object.defineProperty(hostile,"0",{enumerable:true,configurable:true,get(){getterCalls++;return "RiverCloudWorkers";}});
 assert.equal(snapshotOidcWorkerGroups(hostile),null);
 assert.equal(getterCalls,0);
 const sparse=new Array(1);
 assert.equal(snapshotOidcWorkerGroups(sparse),null);
 assert.deepEqual(snapshotOidcWorkerGroups(["RiverCloudWorkers","RiverCloudOperators"]),["RiverCloudWorkers","RiverCloudOperators"]);
});

test("OIDC claim groups reject duplicates, oversized values and hidden properties",()=>{
 assert.equal(snapshotOidcWorkerGroups(["RiverCloudWorkers","RiverCloudWorkers"]),null);
 assert.equal(snapshotOidcWorkerGroups(["x".repeat(129)]),null);
 const hidden=["RiverCloudWorkers"];
 Object.defineProperty(hidden,"extra",{value:"unexpected",enumerable:false});
 assert.equal(snapshotOidcWorkerGroups(hidden),null);
});
