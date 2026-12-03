import test from "node:test";
import assert from "node:assert/strict";
import {createTransferManifest,splitTransferChunks,verifyAndAssembleChunks} from "./cdn-transfer.mjs";

test("creates deterministic chunk manifest and reconstructs file",()=>{
  const source=Buffer.from("RiverCloud distributed transfer ".repeat(12000));
  const manifest=createTransferManifest(source,{chunkBytes:64*1024});
  const chunks=splitTransferChunks(source,manifest);
  assert.equal(manifest.algorithm,"sha256");
  assert.ok(chunks.length>1);
  assert.deepEqual(verifyAndAssembleChunks(manifest,chunks),source);
});
test("rejects altered chunk",()=>{
  const source=Buffer.from("content integrity matters");
  const manifest=createTransferManifest(source,{chunkBytes:64*1024});
  const chunks=splitTransferChunks(source,manifest);
  chunks[0]=Buffer.from("tampered");
  assert.throws(()=>verifyAndAssembleChunks(manifest,chunks),/chunk_layout_mismatch|chunk_integrity_failed/);
});
test("rejects missing and reordered chunks",()=>{
  const source=Buffer.from(Array.from({length:150000},(_,i)=>i%251));
  const manifest=createTransferManifest(source,{chunkBytes:64*1024});
  const chunks=splitTransferChunks(source,manifest);
  assert.throws(()=>verifyAndAssembleChunks(manifest,chunks.slice(1)),/chunk_count_mismatch/);
  assert.throws(()=>verifyAndAssembleChunks(manifest,[chunks[1],chunks[0],chunks[2]]),/chunk_layout_mismatch|chunk_integrity_failed/);
});
test("rejects unsafe chunk sizes and non-buffer input",()=>{
  assert.throws(()=>createTransferManifest("text"),/buffer_required/);
  assert.throws(()=>createTransferManifest(Buffer.alloc(1),{chunkBytes:1}),/invalid_chunk_size/);
});
test("handles empty files with a verifiable manifest",()=>{
  const source=Buffer.alloc(0),manifest=createTransferManifest(source);
  assert.deepEqual(verifyAndAssembleChunks(manifest,[]),source);
});
