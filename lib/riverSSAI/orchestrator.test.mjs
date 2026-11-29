import test from "node:test";import assert from "node:assert/strict";import {submitOrchestration} from "./orchestrator.mjs";
function dbmock(){return {calls:[],async query(sql,p){this.calls.push({sql,p});if(sql.includes("INSERT INTO river_ssai_task_queue"))return {rows:[{id:p[0],status:"queued"}]};if(sql.includes("INSERT INTO river_ssai_operational_memory"))return {rows:[{id:1}]};return {rows:[]};}}}
test("submits plan tasks and memory record",async()=>{let db=dbmock();let r=await submitOrchestration(db,{depth:1,fanout:2,maxNodes:3,brief:"test"});assert.equal(r.status,"queued");assert.equal(r.queuedCount,3);assert.equal(db.calls.length,4);});
test("rejects too large task plan",async()=>assert.rejects(submitOrchestration(dbmock(),{maxNodes:99})));
