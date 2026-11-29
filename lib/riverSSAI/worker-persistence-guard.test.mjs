import test from "node:test";
import assert from "node:assert/strict";
import {runOneTask} from "./worker.mjs";

function makeDb(task,{memoryError=false}={}){
 const calls=[];
 return {calls,db:{query:async(sql,params)=>{
  calls.push({sql,params});
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=CASE"))return {rows:[]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status='running'"))return {rows:[task]};
  if(sql.startsWith("INSERT INTO river_ssai_operational_memory")){
    if(memoryError)throw new Error("memory storage unavailable");
    return {rows:[{id:"mem"}]};
  }
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"))return {rows:[{id:task.id,status:params[1]}]};
  throw new Error("unexpected query");
 }}};
}

test("memory persistence failure prevents task completion and schedules retry",async()=>{
 const task={id:"memory-fail",task_type:"research",payload:{brief:"persist"},attempts:1,max_attempts:2,agent_id:"nova"};
 const {db,calls}=makeDb(task,{memoryError:true});
 const result=await runOneTask(db,{model:async()=> "model output"});
 assert.equal(result.status,"retry-queued");
 const finish=calls.find(c=>c.sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"));
 assert.equal(finish.params[1],"queued");
 assert.match(finish.params[2].error,/memory storage unavailable/);
});

test("unsupported task type is rejected before model invocation",async()=>{
 const task={id:"unsupported",task_type:"intrusion",payload:{brief:"unsafe"},attempts:1,max_attempts:1,agent_id:"nova"};
 const {db,calls}=makeDb(task);
 let modelCalled=false;
 const result=await runOneTask(db,{model:async()=>{modelCalled=true;return "should not run";}});
 assert.equal(result.status,"failed");
 assert.equal(modelCalled,false);
 const finish=calls.find(c=>c.sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"));
 assert.equal(finish.params[1],"failed");
 assert.match(finish.params[2].error,/Unsupported task type/);
});
