import test from "node:test";
import assert from "node:assert/strict";
import {planTaskTree} from "./task-tree-planner.mjs";
test("bounded task tree returns plan only",()=>{const p=planTaskTree({depth:2,fanout:3,maxNodes:10});assert.equal(p.status,"plan-only");assert.ok(p.nodes.length<=10);});
test("unsupported task rejected",()=>assert.throws(()=>planTaskTree({taskType:"execute-payment"})));
test("unbounded configuration rejected",()=>assert.throws(()=>planTaskTree({maxNodes:1000})));
