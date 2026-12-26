import http from "node:http";
import crypto from "node:crypto";
import { Queue, Job } from "bullmq";
import {
  S3Client, CreateMultipartUploadCommand, UploadPartCommand,
  CompleteMultipartUploadCommand, AbortMultipartUploadCommand,
  HeadObjectCommand, GetObjectCommand, PutBucketCorsCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const PORT = Number(process.env.PORT || 8788);
const TOKEN = process.env.RIVERCLOUD_API_TOKEN || "";
const BUCKET = process.env.S3_BUCKET || "rivercloud-media";
const MAX_BYTES = Number(process.env.MAX_UPLOAD_BYTES || 4294967296);
const PART_SIZE = Number(process.env.PART_SIZE_BYTES || 16777216);
const ORIGIN = process.env.ALLOWED_ORIGIN || "";
const s3Config = {
  region: process.env.S3_REGION || "us-east-1",
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY || "", secretAccessKey: process.env.S3_SECRET_KEY || "" }
};
const s3 = new S3Client({ ...s3Config, endpoint: process.env.S3_ENDPOINT || "http://127.0.0.1:9000" });
// Browser-facing presigned URLs must use the public HTTPS gateway, never Docker's private hostname.
const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT || "";
if (!publicEndpoint || new URL(publicEndpoint).protocol !== "https:") throw new Error("S3_PUBLIC_ENDPOINT must be a public HTTPS gateway URL");
const presignS3 = new S3Client({ ...s3Config, endpoint: publicEndpoint });
const redisUrl = new URL(process.env.REDIS_URL || "redis://redis:6379");
const queueConnection = { host: redisUrl.hostname, port: Number(redisUrl.port || 6379), username: redisUrl.username || undefined, password: redisUrl.password || undefined, maxRetriesPerRequest: null };
const compressionQueue = new Queue("river-video-compress", { connection: queueConnection });

function send(res, status, data) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
}
function authorized(req) {
  const value = req.headers.authorization || "";
  const supplied = value.startsWith("Bearer ") ? value.slice(7) : "";
  if (!TOKEN || !supplied) return false;
  const a = Buffer.from(supplied), b = Buffer.from(TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function body(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64 * 1024) throw new Error("Request body too large");
  }
  return JSON.parse(raw || "{}");
}
function ownsObject(ownerId, key) {
  return typeof ownerId === "string" && /^[0-9a-f-]{36}$/i.test(ownerId) && typeof key === "string" && key.startsWith(`users/${ownerId}/videos/`);
}
function safeName(name) {
  return String(name || "video").normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "video";
}
function cors(req, res) {
  const origin = req.headers.origin;
  if (ORIGIN && origin === ORIGIN) {
    res.setHeader("access-control-allow-origin", ORIGIN);
    res.setHeader("vary", "Origin");
    res.setHeader("access-control-allow-headers", "authorization,content-type");
    res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
  }
}
const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true, service: "RiverCloud Media" });
  if (!authorized(req)) return send(res, 401, { error: "Unauthorized" });
  try {
    if (req.method === "POST" && url.pathname === "/v1/uploads") {
      const input = await body(req);
      const size = Number(input.size);
      const type = String(input.contentType || "");
      if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES) return send(res, 413, { error: "File exceeds RiverCloud 4 GiB limit" });
      if (!type.startsWith("video/")) return send(res, 415, { error: "Only video uploads are enabled in this first release" });
      const ownerId = String(input.ownerId || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) return send(res, 400, { error: "Valid ownerId required" });
      const key = `users/${ownerId}/videos/${crypto.randomUUID()}-${safeName(input.fileName)}`;
      const created = await s3.send(new CreateMultipartUploadCommand({ Bucket: BUCKET, Key: key, ContentType: type, Metadata: { originalname: safeName(input.fileName) } }));
      const partCount = Math.ceil(size / PART_SIZE);
      if (partCount > 10000) throw new Error("Multipart upload has too many parts");
      return send(res, 201, { uploadId: created.UploadId, key, bucket: BUCKET, size, partSize: PART_SIZE, partCount });
    }
    if (req.method === "POST" && url.pathname === "/v1/uploads/part-url") {
      const input = await body(req);
      const partNumber = Number(input.partNumber);
      if (!ownsObject(input.ownerId, input.key) || !input.uploadId || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) return send(res, 400, { error: "Invalid multipart part request" });
      const command = new UploadPartCommand({ Bucket: BUCKET, Key: String(input.key), UploadId: String(input.uploadId), PartNumber: partNumber });
      return send(res, 200, { url: await getSignedUrl(presignS3, command, { expiresIn: 900 }) });
    }
    if (req.method === "POST" && url.pathname === "/v1/uploads/complete") {
      const input = await body(req);
      if (!ownsObject(input.ownerId, input.key) || !input.uploadId || !Array.isArray(input.parts) || !input.parts.length || input.parts.length > 10000) return send(res, 400, { error: "Invalid completion request" });
      const parts = input.parts.map(p => ({ PartNumber: Number(p.partNumber), ETag: String(p.etag) })).sort((a,b) => a.PartNumber-b.PartNumber);
      if (parts.some((p,i) => !Number.isInteger(p.PartNumber) || p.PartNumber !== i+1 || !p.ETag)) return send(res, 400, { error: "Multipart parts are incomplete or invalid" });
      await s3.send(new CompleteMultipartUploadCommand({ Bucket: BUCKET, Key: String(input.key), UploadId: String(input.uploadId), MultipartUpload: { Parts: parts } }));
      const object = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: String(input.key) }));
      if (!object.ContentLength || object.ContentLength > MAX_BYTES) return send(res, 422, { error: "Completed object size is invalid" });
      return send(res, 200, { ok: true, key: input.key, size: object.ContentLength, contentType: object.ContentType });
    }
    if (req.method === "POST" && url.pathname === "/v1/uploads/read-url") {
      const input = await body(req);
      if (!ownsObject(input.ownerId, input.key)) return send(res, 400, { error: "Invalid media read request" });
      const object = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: String(input.key) }));
      if (!object.ContentLength || object.ContentLength > MAX_BYTES) return send(res, 404, { error: "Media object not found" });
      const command = new GetObjectCommand({
        Bucket: BUCKET,
        Key: String(input.key),
        ResponseContentDisposition: "inline",
        ResponseContentType: object.ContentType || "application/octet-stream"
      });
      const expiresIn = 900;
      return send(res, 200, { url: await getSignedUrl(presignS3 || s3, command, { expiresIn }), expiresIn, size: object.ContentLength, contentType: object.ContentType || "application/octet-stream" });
    }
    if (req.method === "POST" && url.pathname === "/v1/uploads/abort") {
      const input = await body(req);
      if (!ownsObject(input.ownerId, input.key) || !input.uploadId) return send(res, 400, { error: "Invalid abort request" });
      await s3.send(new AbortMultipartUploadCommand({ Bucket: BUCKET, Key: String(input.key), UploadId: String(input.uploadId) }));
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/v1/compress/jobs") {
      const input = await body(req);
      const ownerId = String(input.ownerId || "");
      const sourceKey = String(input.sourceKey || "");
      const profile = String(input.profile || "");
      if (!ownsObject(ownerId, sourceKey) || !["high", "balanced", "data_saver"].includes(profile)) return send(res, 400, { error: "Invalid compression request" });
      const source = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: sourceKey }));
      if (!source.ContentLength || source.ContentLength > 2147483648 || !String(source.ContentType || "").startsWith("video/")) return send(res, 413, { error: "Source video is invalid or exceeds 2 GiB" });
      const job = await compressionQueue.add("compress", { ownerId, sourceKey, profile }, { attempts: 2, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: { age: 86400, count: 1000 }, removeOnFail: { age: 604800, count: 2000 } });
      return send(res, 202, { jobId: String(job.id), state: "queued" });
    }
    if (req.method === "POST" && url.pathname === "/v1/compress/jobs/status") {
      const input = await body(req);
      const ownerId = String(input.ownerId || "");
      const jobId = String(input.jobId || "");
      if (!/^[0-9a-f-]{36}$/i.test(ownerId) || !/^[0-9]+$/.test(jobId)) return send(res, 400, { error: "Invalid compression job request" });
      const job = await Job.fromId(compressionQueue, jobId);
      if (!job || job.data.ownerId !== ownerId) return send(res, 404, { error: "Compression job not found" });
      const state = await job.getState();
      const result = job.returnvalue || null;
      return send(res, 200, { jobId, state, progress: Number(job.progress || 0), result: state === "completed" ? result : null, error: state === "failed" ? String(job.failedReason || "Compression failed").slice(0, 300) : null });
    }
    return send(res, 404, { error: "Not found" });
  } catch (error) {
    return send(res, 500, { error: "RiverCloud request failed", detail: error.message });
  }
});
async function start() {
  if (ORIGIN) await s3.send(new PutBucketCorsCommand({ Bucket: BUCKET, CORSConfiguration: { CORSRules: [{ AllowedOrigins: [ORIGIN], AllowedMethods: ["PUT", "GET", "HEAD"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 }] } }));
  server.listen(PORT, "0.0.0.0", () => console.log(`RiverCloud Media API listening on ${PORT}`));
}
start().catch((error) => { console.error("RiverCloud startup failed", error); process.exit(1); });
