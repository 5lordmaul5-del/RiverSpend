import test from "node:test";
import assert from "node:assert/strict";
import {runOneTask} from "./worker.mjs";

function mockDb(task){
 const calls=[];
 const db={query:async(sql,params)=>{
  calls.push({sql,params});
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=CASE"))return {rows:[]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status='running'"))return {rows:[task]};
  if(sql.startsWith("INSERT INTO river_ssai_operational_memory"))return {rows:[{id:"mem-1"}]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"))return {rows:[{id:task.id,status:params[1]}]};
  throw new Error("unexpected query");
 }};
 return {db,calls};
}

test("worker converts timeout into bounded retry status",async()=>{
 const task={id:"timeout-1",task_type:"research",payload:{brief:"timeout"},attempts:1,max_attempts:2,agent_id:"nova"};
 const {db,calls}=mockDb(task);
 const result=await runOneTask(db,{model:()=>new Promise(()=>{}),timeoutMs:1000});
 assert.equal(result.status,"retry-queued");
 const finish=calls.find(c=>c.sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"));
 assert.equal(finish.params[1],"queued");
 assert.match(finish.params[2].error,/timed out/i);
});

test("worker rejects empty model output and records task failure/retry",async()=>{
 const task={id:"empty-1",task_type:"summarize",payload:{brief:"empty"},attempts:2,max_attempts:3,agent_id:"nova"};
 const {db,calls}=mockDb(task);
 const result=await runOneTask(db,{model:async()=>""});
 assert.equal(result.status,"retry-queued");
 const finish=calls.find(c=>c.sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"));
 assert.equal(finish.params[1],"queued");
 assert.match(finish.params[2].error,/Invalid model output/);
});

test("worker rejects oversized output and retries without storing it as memory",async()=>{
 const task={id:"oversize-1",task_type:"build",payload:{brief:"oversized"},attempts:1,max_attempts:2,agent_id:"nova"};
 const {db,calls}=mockDb(task);
 const result=await runOneTask(db,{model:async()=> "x".repeat(20001)});
 assert.equal(result.status,"retry-queued");
 assert.equal(calls.some(c=>c.sql.startsWith("INSERT INTO river_ssai_operational_memory")),false);
 const finish=calls.find(c=>c.sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"));
 assert.match(finish.params[2].error,/Invalid model output/);
});
