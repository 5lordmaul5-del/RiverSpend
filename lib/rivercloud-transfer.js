// Browser-side RiverCloud transfer adapter for private Signals attachments.
// Stores independently verifiable chunks in the existing private Supabase bucket.
// Access remains governed by the bucket's existing Storage RLS policies.
const CHUNK_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 512 * 1024 * 1024;
const BUCKET = "signals-private-media";

async function sha256(blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function safeId(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(value)) throw new Error("invalid_transfer_id");
  return value;
}

export async function uploadRiverCloudAttachment(supabase, { userId, messageId, file, onProgress }) {
  safeId(userId); safeId(messageId);
  if (!(file instanceof Blob) || file.size > MAX_FILE_BYTES) throw new Error("attachment_size_not_supported");
  const root = userId + "/rivercloud/" + messageId;
  const chunks = [];
  const count = Math.ceil(file.size / CHUNK_BYTES);
  for (let index = 0; index < count; index++) {
    const start = index * CHUNK_BYTES;
    const part = file.slice(start, Math.min(start + CHUNK_BYTES, file.size));
    const hash = await sha256(part);
    const path = root + "/chunk-" + String(index).padStart(6, "0") + "-" + hash.slice(0, 16);
    const { error } = await supabase.storage.from(BUCKET).upload(path, part, {
      contentType: "application/octet-stream", upsert: false
    });
    if (error) {
      await supabase.storage.from(BUCKET).remove(chunks.map(chunk => chunk.path));
      throw error;
    }
    chunks.push({ index, path, size: part.size, sha256: hash });
    if (onProgress) onProgress(Math.round(((index + 1) / Math.max(count, 1)) * 100));
  }
  const manifest = {
    version: 1, algorithm: "SHA-256", size: file.size, chunkBytes: CHUNK_BYTES,
    fileName: "manifest.json", fileSha256: await sha256(file), chunks
  };
  const manifestPath = root + "/manifest.json";
  const { error: manifestError } = await supabase.storage.from(BUCKET).upload(
    manifestPath, new Blob([JSON.stringify(manifest)], { type: "application/json" }),
    { contentType: "application/json", upsert: false }
  );
  if (manifestError) {
    await supabase.storage.from(BUCKET).remove(chunks.map(chunk => chunk.path));
    throw manifestError;
  }
  return { path: manifestPath, manifest, transport: "rivercloud-chunked-v1" };
}

export async function downloadRiverCloudAttachment(supabase, manifestPath) {
  if (typeof manifestPath !== "string" || !manifestPath.includes("/rivercloud/") || !manifestPath.endsWith("/manifest.json")) {
    throw new Error("invalid_transfer_manifest_path");
  }
  const { data: manifestUrl, error: manifestUrlError } = await supabase.storage.from(BUCKET).createSignedUrl(manifestPath, 300);
  if (manifestUrlError || !manifestUrl?.signedUrl) throw manifestUrlError || new Error("manifest_url_unavailable");
  const manifestResponse = await fetch(manifestUrl.signedUrl);
  if (!manifestResponse.ok) throw new Error("manifest_download_failed");
  const manifest = await manifestResponse.json();
  if (manifest?.version !== 1 || manifest?.algorithm !== "SHA-256" ||
      !Number.isSafeInteger(manifest.size) || manifest.size < 0 || manifest.size > MAX_FILE_BYTES ||
      !Array.isArray(manifest.chunks) || manifest.chunks.length > Math.ceil(MAX_FILE_BYTES / CHUNK_BYTES)) {
    throw new Error("invalid_transfer_manifest");
  }
  const parts = [];
  let total = 0;
  for (let index = 0; index < manifest.chunks.length; index++) {
    const chunk = manifest.chunks[index];
    if (!chunk || chunk.index !== index || typeof chunk.path !== "string" ||
        !chunk.path.startsWith(manifestPath.slice(0, manifestPath.lastIndexOf("/") + 1) + "chunk-") ||
        !Number.isSafeInteger(chunk.size) || chunk.size < 0 || chunk.size > CHUNK_BYTES ||
        !/^[a-f0-9]{64}$/.test(chunk.sha256)) throw new Error("invalid_transfer_chunk");
    const { data: signed, error } = await supabase.storage.from(BUCKET).createSignedUrl(chunk.path, 300);
    if (error || !signed?.signedUrl) throw error || new Error("chunk_url_unavailable");
    const response = await fetch(signed.signedUrl);
    if (!response.ok) throw new Error("chunk_download_failed");
    const part = await response.blob();
    if (part.size !== chunk.size || await sha256(part) !== chunk.sha256) throw new Error("chunk_integrity_failed");
    parts.push(part); total += part.size;
  }
  if (total !== manifest.size) throw new Error("transfer_size_mismatch");
  const output = new Blob(parts);
  if (await sha256(output) !== manifest.fileSha256) throw new Error("file_integrity_failed");
  return output;
}
