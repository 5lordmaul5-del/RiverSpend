import test from "node:test";
import assert from "node:assert/strict";
import { descriptorFor, parseAgentId, createReplicaBatch, catalogStats } from "./billion-agent-catalog.mjs";

test("lazy descriptor is deterministic and virtual",()=>{const d=descriptorFor(42);assert.equal(d.index,42);assert.equal(d.virtual,true);assert.equal(parseAgentId(d.id),42);});
test("batch bounded",()=>{assert.equal(createReplicaBatch({count:4}).length,4);assert.throws(()=>createReplicaBatch({count:31}));});
test("id rejects invalid range",()=>{assert.throws(()=>parseAgentId("nope"));assert.throws(()=>parseAgentId("rsagent-1000000000"));});
test("stats don't imply live process creation",()=>{const s=catalogStats();assert.equal(s.virtualAgents,1_000_000_000);assert.equal(s.liveProcesses,0);});
