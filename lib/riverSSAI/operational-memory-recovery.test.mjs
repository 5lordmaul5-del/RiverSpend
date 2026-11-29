import test from "node:test";
import assert from "node:assert/strict";
import {recoverExpiredTasks,claimNextTask} from "./operational-memory.mjs";

test("recovery SQL requeues expired leases below retry cap and fails exhausted tasks",async()=>{
 let sql="",params;
 const db={query:async(q,p)=>{sql=q;params=p;return {rows:[{id:"expired-1",status:"queued"},{id:"expired-2",status:"failed"}]}}};
 const rows=await recoverExpiredTasks(db);
 assert.equal(rows.length,2);
 assert.match(sql,/lease_until<=NOW\(\)/);
 assert.match(sql,/attempts>=max_attempts/);
 assert.match(sql,/lease_until=NULL/);
 assert.match(sql,/reason/);
});

test("claim operation validates lease bounds and recovers before claiming",async()=>{
 const calls=[];
 const db={query:async(q,p)=>{calls.push(q);if(q.startsWith("UPDATE river_ssai_task_queue SET status=CASE"))return {rows:[]};if(q.startsWith("UPDATE river_ssai_task_queue SET status='running'"))return {rows:[]};throw new Error("unexpected query");}};
 assert.equal(await claimNextTask(db,{leaseMs:120000}),null);
 assert.equal(calls.length,2);
 await assert.rejects(claimNextTask(db,{leaseMs:1}),/Invalid lease duration/);
});
