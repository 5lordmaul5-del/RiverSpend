// RiverCloud CDN transfer primitives: deterministic chunk manifests and integrity checks.
// Transport and edge-cache adapters are intentionally separate; this module never serves public content.
import {createHash} from "node:crypto";

const DEFAULT_CHUNK_BYTES=1024*1024;
const MAX_CHUNK_BYTES=8*1024*1024;
const MAX_FILE_BYTES=512*1024*1024;

function sha256(value){return createHash("sha256").update(value).digest("hex");}

export function createTransferManifest(input,{chunkBytes=DEFAULT_CHUNK_BYTES}={}){
  if(!Buffer.isBuffer(input))throw new TypeError("buffer_required");
  if(input.length>MAX_FILE_BYTES)throw new RangeError("file_too_large");
  if(!Number.isSafeInteger(chunkBytes)||chunkBytes<64*1024||chunkBytes>MAX_CHUNK_BYTES)throw new RangeError("invalid_chunk_size");
  const chunks=[];
  for(let offset=0,index=0;offset<input.length;offset+=chunkBytes,index++){
    const data=input.subarray(offset,Math.min(offset+chunkBytes,input.length));
    chunks.push(Object.freeze({index,offset,size:data.length,sha256:sha256(data)}));
  }
  return Object.freeze({version:1,algorithm:"sha256",size:input.length,chunkBytes,fileSha256:sha256(input),chunks:Object.freeze(chunks)});
}

export function verifyAndAssembleChunks(manifest,parts){
  if(!manifest||manifest.version!==1||manifest.algorithm!=="sha256"||!Array.isArray(manifest.chunks))throw new TypeError("invalid_manifest");
  if(!Number.isSafeInteger(manifest.size)||manifest.size<0||manifest.size>MAX_FILE_BYTES)throw new RangeError("invalid_manifest_size");
  if(!Array.isArray(parts)||parts.length!==manifest.chunks.length)throw new Error("chunk_count_mismatch");
  const buffers=[];
  let expectedOffset=0;
  for(let i=0;i<manifest.chunks.length;i++){
    const meta=manifest.chunks[i],part=parts[i];
    if(!meta||meta.index!==i||meta.offset!==expectedOffset||!Buffer.isBuffer(part)||part.length!==meta.size)throw new Error("chunk_layout_mismatch");
    if(sha256(part)!==meta.sha256)throw new Error("chunk_integrity_failed");
    buffers.push(part);expectedOffset+=part.length;
  }
  if(expectedOffset!==manifest.size)throw new Error("file_size_mismatch");
  const output=Buffer.concat(buffers);
  if(sha256(output)!==manifest.fileSha256)throw new Error("file_integrity_failed");
  return output;
}

export function splitTransferChunks(input,manifest){
  if(!Buffer.isBuffer(input))throw new TypeError("buffer_required");
  if(!manifest||manifest.size!==input.length)throw new Error("manifest_size_mismatch");
  return manifest.chunks.map(({offset,size})=>input.subarray(offset,offset+size));
}
