import test from "node:test";
import assert from "node:assert/strict";
import {runOneTask} from "./worker.mjs";
test("SUPREME worker prepares bounded plan and supplies evidence to injected model",async()=>{
 let savedPrompt="",finished=false;
 const task={id:"task-1",task_type:"research",payload:{supreme:true,brief:"astronomia",scope:"test",chunks:[{text:"stelle astronomia",sourceId:"s1",verificationStatus:"reviewed"}]},attempts:1,max_attempts:2,agent_id:"Nova-SUPREME"};
 const db={query:async(sql,params)=>{
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=CASE"))return {rows:[]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status='running'"))return {rows:[task]};
  if(sql.startsWith("INSERT INTO river_ssai_operational_memory"))return {rows:[{}]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=$2")){finished=true;return {rows:[{}]};}
  throw new Error("unexpected query");
 }};
 const result=await runOneTask(db,{model:async({prompt})=>{savedPrompt=prompt;return "Risposta test";}});
 assert.equal(result.status,"completed");assert.equal(result.mode,"supreme");assert.ok(savedPrompt.includes("SUPREME"));assert.ok(savedPrompt.includes("stelle astronomia"));assert.ok(finished);
});

test("SUPREME worker accepts plain-string evidence chunks",async()=>{
 let savedPrompt="";
 const task={id:"task-plain",task_type:"research",payload:{supreme:true,brief:"astronomia testo prova stringa",scope:"test",chunks:["testo prova stringa"]},attempts:1,max_attempts:2,agent_id:"Nova-SUPREME"};
 let phase=0;
 const db={query:async(sql,params)=>{
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=CASE"))return {rows:[]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status='running'"))return {rows:[task]};
  if(sql.startsWith("INSERT INTO river_ssai_operational_memory"))return {rows:[{}]};
  if(sql.startsWith("UPDATE river_ssai_task_queue SET status=$2"))return {rows:[{}]};
  throw new Error("unexpected query");
 }};
 const result=await runOneTask(db,{model:async({prompt})=>{savedPrompt=prompt;return "Risposta test";}});
 assert.equal(result.status,"completed");
 assert.ok(savedPrompt.includes("testo prova stringa"));
});
