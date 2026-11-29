import test from "node:test";
import assert from "node:assert/strict";
import {runOneTask} from "./worker.mjs";

test("worker queues a retry after model failure and respects attempt budget", async()=>{
 const task={id:"retry-1",task_type:"research",payload:{brief:"retry test",scope:"test"},attempts:1,max_attempts:2,agent_id:"nova"};
 let finishArgs;
 const db={query:async(sql,params)=>{
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=CASE"))return {rows:[]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status='running'"))return {rows:[task]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=$2")){finishArgs=params;return {rows:[{}]};}
  throw new Error("unexpected query");
 }};
 const result=await runOneTask(db,{model:async()=>{throw new Error("temporary model outage");}});
 assert.equal(result.status,"retry-queued");
 assert.equal(finishArgs[1],"queued");
 assert.equal(finishArgs[2].error,"temporary model outage");
 assert.equal(finishArgs[3],1000);
});

test("worker marks task failed when retry budget is exhausted",async()=>{
 const task={id:"retry-2",task_type:"research",payload:{brief:"final attempt",scope:"test"},attempts:2,max_attempts:2,agent_id:"nova"};
 let finishArgs;
 const db={query:async(sql,params)=>{
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=CASE"))return {rows:[]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status='running'"))return {rows:[task]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=$2")){finishArgs=params;return {rows:[{}]};}
  throw new Error("unexpected query");
 }};
 const result=await runOneTask(db,{model:async()=>{throw new Error("permanent model outage");}});
 assert.equal(result.status,"failed");
 assert.equal(finishArgs[1],"failed");
 assert.equal(finishArgs[3],0);
});
