import test from "node:test";
import assert from "node:assert/strict";
import {enqueueSupremeTask} from "./supreme-submit.mjs";
test("submits a bounded SUPREME task with payload marker",async()=>{
 let captured;
 const db={query:async(sql,params)=>{captured={sql,params};return {rows:[{}]};}};
 const result=await enqueueSupremeTask(db,{brief:"Test task",chunks:[{text:"evidence"}]});
 assert.equal(result.status,"queued");assert.equal(result.mode,"supreme");
 assert.ok(captured);assert.equal(captured.params[3],"research");
 const payload=captured.params[4];assert.equal(payload.supreme,true);assert.equal(payload.brief,"Test task");
});
test("rejects invalid brief and excessive evidence chunks",async()=>{
 const db={query:async()=>({rows:[]})};
 await assert.rejects(()=>enqueueSupremeTask(db,{brief:""}));
 await assert.rejects(()=>enqueueSupremeTask(db,{brief:"ok",chunks:Array(101).fill({text:"x"})}));
});
