import test from "node:test";
import assert from "node:assert/strict";
import {normalizeSupremeChunks,MAX_SUPREME_CHUNKS,MAX_SUPREME_EVIDENCE_TOTAL} from "./supreme-input-limits.mjs";
test("normalizer bounds chunk count, per chunk, total text, and metadata",()=>{
 const input=Array.from({length:30},(_,i)=>({title:"t".repeat(500),source:"s".repeat(800),text:"x".repeat(5000)}));
 const out=normalizeSupremeChunks(input);
 assert.ok(out.length<=MAX_SUPREME_CHUNKS);
 assert.ok(out.every(x=>x.text.length<=1200&&x.title.length<=300&&x.source.length<=500));
 assert.ok(out.reduce((n,x)=>n+x.text.length,0)<=MAX_SUPREME_EVIDENCE_TOTAL);
});
test("normalizer accepts strings and ignores invalid entries",()=>{
 const out=normalizeSupremeChunks(["abc",null,{}, {content:"def"}]);
 assert.equal(out.length,2);assert.equal(out[0].text,"abc");assert.equal(out[1].text,"def");
});
test("total evidence budget truncates safely",()=>{
 const out=normalizeSupremeChunks(["a".repeat(1200),...Array(20).fill("b".repeat(1200))]);
 assert.equal(out.reduce((n,x)=>n+x.text.length,0),MAX_SUPREME_EVIDENCE_TOTAL);
});
