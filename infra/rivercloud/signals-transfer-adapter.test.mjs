import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {uploadRiverCloudAttachment,downloadRiverCloudAttachment} from "../../lib/rivercloud-transfer.js";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

function storageMock(){
  const objects=new Map();
  return {
    objects,
    storage:{from(){
      return {
        async upload(path,blob){if(objects.has(path))return {error:new Error("already_exists")};objects.set(path,blob);return {error:null};},
        async createSignedUrl(path){return objects.has(path)?{data:{signedUrl:"mock://"+path},error:null}:{data:null,error:new Error("not_found")};},
        async remove(paths){for(const path of paths)objects.delete(path);return {error:null};}
      };
    }}
  };
}

test("Signals RiverCloud adapter uploads and verifies multi-chunk private attachment",async()=>{
  const mock=storageMock();
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async url=>{
    const path=String(url).slice("mock://".length),blob=mock.objects.get(path);
    return blob?new Response(blob,{status:200}):new Response("",{status:404});
  };
  try{
    const source=new Blob([Uint8Array.from({length:2_300_000},(_,i)=>i%251)],{type:"application/octet-stream"});
    const transfer=await uploadRiverCloudAttachment(mock,{userId:"user-123",messageId:"message-456",file:source});
    assert.equal(transfer.transport,"rivercloud-chunked-v1");
    assert.ok(transfer.manifest.chunks.length>1);
    const restored=await downloadRiverCloudAttachment(mock,transfer.path);
    assert.deepEqual(new Uint8Array(await restored.arrayBuffer()),new Uint8Array(await source.arrayBuffer()));
  }finally{globalThis.fetch=originalFetch;}
});

test("rejects malformed or out-of-scope manifest paths",async()=>{
  const mock=storageMock();
  await assert.rejects(()=>downloadRiverCloudAttachment(mock,"other-user/file.bin"),/invalid_transfer_manifest_path/);
});

test("rejects unsafe ids and oversized files",async()=>{
  const mock=storageMock();
  await assert.rejects(()=>uploadRiverCloudAttachment(mock,{userId:"../escape",messageId:"m1",file:new Blob(["x"])}),/invalid_transfer_id/);
  const oversized={size:512*1024*1024+1};
  await assert.rejects(()=>uploadRiverCloudAttachment(mock,{userId:"u1",messageId:"m1",file:oversized}),/attachment_size_not_supported/);
});
