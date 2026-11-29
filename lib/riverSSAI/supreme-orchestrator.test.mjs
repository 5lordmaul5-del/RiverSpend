import test from "node:test";
import assert from "node:assert/strict";
import {buildSupremePlan,supremeStatus} from "./supreme-orchestrator.mjs";
test("builds a bounded specialist plan",()=>{const p=buildSupremePlan("analisi difesa ransomware e progettazione satellite");assert.equal(p.system,"RiverSSAI SUPREME");assert.ok(p.steps.length<=8);assert.ok(p.specialists.length<=4);assert.ok(p.specialists.some(x=>x.name==="PowerTron"));assert.ok(p.specialists.some(x=>x.name==="SpaceTron"));});
test("rejects empty query",()=>assert.throws(()=>buildSupremePlan(" "),TypeError));
test("rejects excessive or malformed bounds",()=>assert.throws(()=>buildSupremePlan("test",{limits:{maxSteps:100}}),RangeError));
test("status doesn't claim live execution",()=>assert.equal(supremeStatus().executionEnabled,false));
test("plan carries authorization and verification rules",()=>{const p=buildSupremePlan("secure network");assert.ok(p.guardrails.some(x=>x.includes("unauthorized")));assert.ok(p.deliverable.includes("verification"));});
