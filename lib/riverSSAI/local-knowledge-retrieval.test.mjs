import test from "node:test";
import assert from "node:assert/strict";
import {retrieveLocalKnowledge} from "./local-knowledge-retrieval.mjs";
test("retrieves matching chunks and retains source metadata",()=>{const r=retrieveLocalKnowledge("river cloud security",[{text:"RiverCloud security hardening",source_id:4,canonical_uri:"https://example.test",license:"CC0",verification_status:"reviewed"},{text:"History of rivers"}]);assert.equal(r.length,1);assert.equal(r[0].sourceId,4);assert.equal(r[0].verificationStatus,"reviewed");});
test("empty query returns no results",()=>assert.deepEqual(retrieveLocalKnowledge("",[{text:"test"}]),[]));
test("invalid result limit is rejected",()=>assert.throws(()=>retrieveLocalKnowledge("test",[],{limit:0}),RangeError));
test("results are stable when scores tie",()=>{const r=retrieveLocalKnowledge("alpha beta",[{text:"alpha"},{text:"beta"}]);assert.equal(r[0].text,"alpha");});
