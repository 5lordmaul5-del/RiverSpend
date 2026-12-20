import { Worker, Queue } from "bullmq";
import { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { pipeline } from "node:stream/promises";
import { createWriteStream, createReadStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import crypto from "node:crypto";

const redisUrl = new URL(process.env.REDIS_URL || "redis://redis:6379");
const connection = { host: redisUrl.hostname, port: Number(redisUrl.port || 6379), username: redisUrl.username || undefined, password: redisUrl.password || undefined, maxRetriesPerRequest: null };
const queueName = "river-video-compress";
const queue = new Queue(queueName, { connection });
const bucket = process.env.S3_BUCKET || "rivercloud-media";
const s3 = new S3Client({
  region: process.env.S3_REGION || "us-east-1",
  endpoint: process.env.S3_ENDPOINT || "http://minio:9000",
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY || "", secretAccessKey: process.env.S3_SECRET_KEY || "" }
});
const maxInputBytes = Number(process.env.MAX_COMPRESS_INPUT_BYTES || 2147483648);
const maxOutputBytes = Number(process.env.MAX_COMPRESS_OUTPUT_BYTES || 536870912);
const profiles = {
  high: { target: 524288000, maxHeight: 1080, audioKbps: 128 },
  balanced: { target: 262144000, maxHeight: 720, audioKbps: 96 },
  data_saver: { target: 52428800, maxHeight: 720, audioKbps: 64 }
};
function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-8000); });
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve() : reject(new Error("FFmpeg failed: " + stderr.slice(-1200))));
  });
}
async function probeDuration(path) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffprobe", ["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",path], { stdio:["ignore","pipe","pipe"] });
    let out = "", err = "";
    child.stdout.on("data", d => out += d.toString());
    child.stderr.on("data", d => err += d.toString());
    child.on("error", reject);
    child.on("close", code => {
      const duration = Number(out.trim());
      if (code !== 0 || !Number.isFinite(duration) || duration <= 0) reject(new Error("Video duration could not be read: " + err.slice(-500)));
      else resolve(duration);
    });
  });
}
const worker = new Worker(queueName, async job => {
  const { ownerId, sourceKey, profile } = job.data;
  if (!/^[0-9a-f-]{36}$/i.test(ownerId) || typeof sourceKey !== "string" || !sourceKey.startsWith(`users/${ownerId}/videos/`)) throw new Error("Invalid private source key");
  if (!profiles[profile]) throw new Error("Unsupported compression profile");
  const source = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: sourceKey }));
  if (!source.ContentLength || source.ContentLength > maxInputBytes || !String(source.ContentType || "").startsWith("video/")) throw new Error("Source video is invalid or exceeds worker limit");
  const dir = await mkdtemp(join(tmpdir(), "river-video-"));
  const inputPath = join(dir, "source.bin"), outputPath = join(dir, "compressed.mp4");
  try {
    const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: sourceKey }));
    await pipeline(object.Body, createWriteStream(inputPath, { flags: "wx" }));
    const duration = await probeDuration(inputPath);
    const p = profiles[profile];
    const totalKbps = Math.floor((p.target * 8) / duration / 1000 * 0.94);
    const videoKbps = totalKbps - p.audioKbps;
    if (videoKbps < 80) throw new Error("Video troppo lungo per il profilo scelto: seleziona una qualità superiore o il file originale.");
    await job.updateProgress(10);
    await runFfmpeg(["-y","-i",inputPath,"-vf",`scale='min(\${p.maxHeight}*16/9,iw)':'min(\${p.maxHeight},ih)':force_original_aspect_ratio=decrease`,"-c:v","libx264","-preset","veryfast","-b:v",`${videoKbps}k`,"-maxrate",`${videoKbps}k`,"-bufsize",`${videoKbps*2}k`,"-c:a","aac","-b:a",`${p.audioKbps}k`,"-movflags","+faststart","-fs",String(p.target),outputPath]);
    const outputStat = await stat(outputPath);
    if (!outputStat.size || outputStat.size > p.target || outputStat.size > maxOutputBytes) throw new Error("Compressed output did not meet the selected size target");
    const outputKey = `users/${ownerId}/videos/compressed-${crypto.randomUUID()}.mp4`;
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: outputKey, Body: createReadStream(outputPath), ContentLength: outputStat.size, ContentType: "video/mp4", Metadata: { source: "river-video-compress", profile } }));
    await job.updateProgress(100);
    return { outputKey, size: outputStat.size, contentType: "video/mp4", profile };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, { connection, concurrency: Number(process.env.COMPRESS_CONCURRENCY || 1), lockDuration: 900000 });
worker.on("completed", job => console.log("RiverVideo job completed", job.id));
worker.on("failed", (job, error) => console.error("RiverVideo job failed", job?.id, error.message));
console.log("RiverVideo FFmpeg worker ready");
process.on("SIGTERM", async () => { await worker.close(); await queue.close(); process.exit(0); });
