import test from "node:test";import assert from "node:assert/strict";import {classifyFailure,backoffMs} from "./retry-policy.mjs";
test("retries until attempts exhausted",()=>{assert.equal(classifyFailure(1,3,"x").status,"queued");assert.equal(classifyFailure(3,3,"x").status,"failed");});
test("backoff capped",()=>{assert.equal(backoffMs(1),1000);assert.equal(backoffMs(8),30000);});
test("invalid state rejected",()=>assert.throws(()=>classifyFailure(0,3,"x")));
