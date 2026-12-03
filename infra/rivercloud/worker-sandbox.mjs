import { spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { mkdtemp, mkdir, open, readdir, lstat, realpath, rm, writeFile, chmod, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const SOCKET = "unix:///var/run/docker.sock";
const MEMORY = 128 * 1024 * 1024;
const MAX_WORKSPACE_BYTES = 8 * 1024 * 1024;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_FILES = 256;
const MAX_ENTRIES = 512;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const PROFILES = Object.freeze({
  "node-static": Object.freeze({ args: ["--check", "/workspace/index.mjs"], timeoutMs: 60_000 }),
  "node-tests": Object.freeze({ args: ["--test"], timeoutMs: 240_000 })
});

const WORKSPACE_LOADER = [
  "const fs=require('node:fs'),path=require('node:path');",
  "let raw='';",
  "process.stdin.setEncoding('utf8');",
  "process.stdin.on('data',chunk=>{raw+=chunk;if(Buffer.byteLength(raw)>12000000){console.error('workspace_payload_too_large');process.exit(2);}});",
  "process.stdin.on('end',()=>{try{",
  "const payload=JSON.parse(raw),root='/workspace',seen=new Set();",
  "if(!payload||!Array.isArray(payload.files)||payload.files.length>256)throw Error('shape');",
  "let total=0;",
  "for(const item of payload.files){",
  "if(!item||typeof item.path!=='string'||typeof item.data!=='string'||item.path.length>512)throw Error('entry');",
  "const parts=item.path.split('/');",
  "if(!parts.length||parts.length>16||parts.some(part=>! /^[A-Za-z0-9._-]{1,128}$/.test(part)||part.startsWith('.')||part==='node_modules'))throw Error('path');",
  "const last=parts[parts.length-1];",
  "if(/^(?:id_(?:rsa|dsa|ecdsa|ed25519)|authorized_keys|known_hosts|credentials|service-account(?:\\.json)?)$/i.test(last)||/\\.(?:pem|key|p12|pfx)$/i.test(last))throw Error('secret');",
  "if(seen.has(item.path))throw Error('duplicate');seen.add(item.path);",
  "const data=Buffer.from(item.data,'base64');",
  "if(data.toString('base64')!==item.data||data.length>1048576)throw Error('encoding');",
  "total+=data.length;if(total>8388608)throw Error('size');",
  "const target=path.resolve(root,...parts);if(!target.startsWith(root+'/'))throw Error('escape');",
  "fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o755});",
  "fs.writeFileSync(target,data,{flag:'wx',mode:0o644});",
  "}",
  "console.log('workspace-ready:'+payload.files.length+':'+total);",
  "}catch{console.error('workspace_payload_invalid');process.exitCode=2;}});"
].join("");

function dockerEnv() {
  const env = {
    PATH: process.env.PATH || "/usr/bin:/bin",
    HOME: process.env.HOME || "/tmp",
    DOCKER_CONFIG: process.env.DOCKER_CONFIG
  };
  for (const key of Object.keys(env)) if (env[key] === undefined) delete env[key];
  return env;
}

function runDocker(args, { timeoutMs = 15_000, signal, maxOutputBytes = 64 * 1024, input } = {}) {
  return new Promise(resolve => {
    let child;
    let timer;
    let settled = false;
    let timedOut = false;
    let aborted = false;
    let spawnError = null;
    let stdoutBytes = 0;
    let stderrBytes = 0;
    const stdout = [];
    const stderr = [];
    const append = (target, chunk, current) => {
      const room = Math.max(0, maxOutputBytes - current);
      if (room) target.push(chunk.subarray(0, room));
      return current + chunk.length;
    };
    const finish = (code, closeSignal) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve({
        code,
        signal: closeSignal,
        timedOut,
        aborted,
        error: spawnError,
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
        outputTruncated: stdoutBytes + stderrBytes > maxOutputBytes,
        outputBytes: stdoutBytes + stderrBytes
      });
    };
    const onAbort = () => {
      aborted = true;
      child?.kill("SIGKILL");
    };
    try {
      child = spawn("docker", ["--host", SOCKET, ...args], {
        shell: false,
        stdio: ["pipe", "pipe", "pipe"],
        env: dockerEnv()
      });
    } catch (error) {
      spawnError = error;
      finish(null, null);
      return;
    }
    child.stdout.on("data", chunk => { stdoutBytes = append(stdout, chunk, stdoutBytes); });
    child.stderr.on("data", chunk => { stderrBytes = append(stderr, chunk, stderrBytes); });
    child.once("error", error => { spawnError = error; });
    child.stdin.on("error", error => { if (error.code !== "EPIPE") spawnError = error; });
    timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
    child.stdin.end(input);
    child.once("close", finish);
  });
}

function requireDockerSuccess(result, operation) {
  if (result.error) throw new Error("worker_docker_unavailable:" + operation + ":" + result.error.code);
  if (result.timedOut) throw new Error("worker_docker_timeout:" + operation);
  if (result.aborted) throw new Error("worker_execution_aborted:" + operation);
  if (result.code !== 0) throw new Error("worker_docker_failed:" + operation + ":" + result.stderr.slice(0, 512));
  return result.stdout.trim();
}

function dockerSucceeded(result) {
  return !result.error && !result.timedOut && !result.aborted && result.code === 0;
}
function dockerReportsMissingContainer(result) {
  return !result.error && !result.timedOut && !result.aborted &&
    /no such container/i.test(result.stderr);
}
async function removeContainer(reference) {
  const first = await runDocker(["rm", "-f", reference], { timeoutMs: 15_000 });
  if (dockerSucceeded(first) || dockerReportsMissingContainer(first)) return;
  const killed = await runDocker(["kill", reference], { timeoutMs: 15_000 });
  if (!dockerSucceeded(killed) && !dockerReportsMissingContainer(killed)) {
    throw new Error("worker_container_cleanup_failed");
  }
  const retry = await runDocker(["rm", "-f", reference], { timeoutMs: 15_000 });
  if (!dockerSucceeded(retry) && !dockerReportsMissingContainer(retry)) {
    throw new Error("worker_container_cleanup_failed");
  }
}

async function readBounded(handle, limit) {
  const chunks = [];
  const buffer = Buffer.alloc(64 * 1024);
  let total = 0;
  while (true) {
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
    if (!bytesRead) break;
    total += bytesRead;
    if (total > limit) throw new Error("worker_workspace_file_too_large");
    chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
  }
  return Buffer.concat(chunks, total);
}

async function snapshotWorkspace(source) {
  if (typeof source !== "string" || !source || source.length > 4096) throw new Error("worker_workspace_invalid");
  const sourceInfo = await lstat(source);
  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink() ||
      (typeof process.getuid === "function" && sourceInfo.uid !== process.getuid()) ||
      (sourceInfo.mode & 0o077) !== 0) throw new Error("worker_workspace_must_be_private_directory");
  const root = await realpath(source);
  const snapshot = await mkdtemp(path.join(os.tmpdir(), "rivercloud-worker-snapshot-"));
  await chmod(snapshot, 0o700);
  let totalBytes = 0;
  let fileCount = 0;
  const names = new Set();

  async function copyDirectory(src, dst, prefix = "") {
    const entries = await readdir(src, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const name = entry.name;
      if (!/^[A-Za-z0-9._-]{1,128}$/.test(name) || name.startsWith(".") ||
          name === "node_modules" ||
          /^(?:id_(?:rsa|dsa|ecdsa|ed25519)|authorized_keys|known_hosts|credentials|service-account(?:\.json)?)$/i.test(name) ||
          /\.(?:pem|key|p12|pfx)$/i.test(name)) {
        throw new Error("worker_workspace_entry_not_allowed");
      }
      const relative = prefix ? prefix + "/" + name : name;
      if (relative.length > 512 || names.has(relative) || names.size >= MAX_ENTRIES) {
        throw new Error("worker_workspace_path_invalid");
      }
      names.add(relative);
      const sourcePath = path.join(src, name);
      const targetPath = path.join(dst, name);
      const info = await lstat(sourcePath);
      if (info.isSymbolicLink()) throw new Error("worker_workspace_symlink_rejected");
      if (info.isDirectory()) {
        await mkdir(targetPath, { mode: 0o755 });
        await copyDirectory(sourcePath, targetPath, relative);
        continue;
      }
      if (!info.isFile() || info.nlink !== 1 || (info.mode & 0o022) !== 0 ||
          info.size > MAX_FILE_BYTES || ++fileCount > MAX_FILES) {
        throw new Error("worker_workspace_file_not_allowed");
      }
      const handle = await open(sourcePath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
      try {
        const before = await handle.stat({ bigint: true });
        if (!before.isFile() || before.nlink !== 1n || before.size > BigInt(MAX_FILE_BYTES) ||
            before.dev !== BigInt(info.dev) || before.ino !== BigInt(info.ino)) {
          throw new Error("worker_workspace_file_changed");
        }
        const content = await readBounded(handle, MAX_FILE_BYTES);
        const after = await handle.stat({ bigint: true });
        if (after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size ||
            after.mtimeNs !== before.mtimeNs || BigInt(content.length) !== before.size) {
          throw new Error("worker_workspace_file_changed");
        }
        totalBytes += content.length;
        if (totalBytes > MAX_WORKSPACE_BYTES) throw new Error("worker_workspace_too_large");
        await writeFile(targetPath, content, { mode: 0o644, flag: "wx" });
      } finally {
        await handle.close();
      }
    }
  }

  try {
    await copyDirectory(root, snapshot);
    const copied = await readdir(snapshot, { withFileTypes: true });
    return { path: snapshot, files: fileCount, bytes: totalBytes, names: copied.map(entry => entry.name) };
  } catch (error) {
    await rm(snapshot, { recursive: true, force: true });
    throw error;
  }
}

function digestWorkspaceFiles(files) {
  const hash = createHash("sha256").update("rivercloud-workspace-v1\u0000");
  for (const file of files) {
    const name = Buffer.from(file.path, "utf8");
    const content = Buffer.from(file.data, "base64");
    if (content.toString("base64") !== file.data) throw new Error("worker_snapshot_encoding_invalid");
    const nameLength = Buffer.alloc(4);
    nameLength.writeUInt32BE(name.length);
    const contentLength = Buffer.alloc(8);
    contentLength.writeBigUInt64BE(BigInt(content.length));
    hash.update(nameLength).update(name).update(contentLength).update(content);
  }
  return hash.digest("hex");
}

async function buildWorkspacePayload(snapshotPath) {
  const files = [];
  let totalBytes = 0;
  async function visit(dir, prefix = "") {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const relative = prefix ? prefix + "/" + entry.name : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await visit(full, relative);
      } else {
        const info = await lstat(full);
        if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 ||
            info.size > MAX_FILE_BYTES || files.length >= MAX_FILES) {
          throw new Error("worker_snapshot_invalid");
        }
        const data = await readFile(full);
        totalBytes += data.length;
        if (data.length !== info.size || totalBytes > MAX_WORKSPACE_BYTES) {
          throw new Error("worker_snapshot_size_mismatch");
        }
        files.push({ path: relative, data: data.toString("base64") });
      }
    }
  }
  await visit(snapshotPath);
  return { json: JSON.stringify({ files }), digest: digestWorkspaceFiles(files) };
}

export async function calculateWorkspaceDigest(workspace) {
  const snapshot = await snapshotWorkspace(workspace);
  try {
    return (await buildWorkspacePayload(snapshot.path)).digest;
  } finally {
    await rm(snapshot.path, { recursive: true, force: true });
  }
}

function verifyContainerPolicy(info) {
  const host = info?.HostConfig;
  const config = info?.Config;
  const mounts = Array.isArray(info?.Mounts) ? info.Mounts : [];
  const tmpfs = host?.Tmpfs && typeof host.Tmpfs === "object" ? Object.keys(host.Tmpfs).sort() : [];
  const ulimits = Array.isArray(host?.Ulimits) ? host.Ulimits : [];
  const limit = name => ulimits.find(item => item?.Name === name);
  const nofile = limit("nofile");
  const fsize = limit("fsize");
  const core = limit("core");
  const security = Array.isArray(host?.SecurityOpt) ? host.SecurityOpt : [];
  const workspaceTmpfs = host?.Tmpfs?.["/workspace"] || "";
  const tempTmpfs = host?.Tmpfs?.["/tmp"] || "";
  const mountDestinations = mounts.map(item => item?.Destination).sort();
  const mountsSafe = mounts.every(item => item?.Type === "tmpfs" &&
    ["/workspace", "/tmp"].includes(item.Destination)) &&
    (mounts.length === 0 || mountDestinations.join(",") === "/tmp,/workspace");
  if (!host || !config || config.User !== "1000:1000" || config.WorkingDir !== "/workspace" ||
      !Array.isArray(config.Entrypoint) || config.Entrypoint[0] !== "node" ||
      !Array.isArray(config.Cmd) || config.Cmd[0] !== "-e" ||
      host.NetworkMode !== "none" || host.IpcMode !== "private" || host.ReadonlyRootfs !== true ||
      host.Privileged !== false || host.Memory !== MEMORY || host.MemorySwap !== MEMORY ||
      host.NanoCpus !== 250_000_000 || host.PidsLimit !== 64 || host.ShmSize !== 16 * 1024 * 1024 ||
      !Array.isArray(host.CapDrop) || !host.CapDrop.includes("ALL") ||
      !security.some(value => value === "no-new-privileges" || value === "no-new-privileges:true") ||
      tmpfs.join(",") !== "/tmp,/workspace" ||
      !["rw", "noexec", "nosuid", "nodev", "size=8m", "uid=1000", "gid=1000"].every(flag => workspaceTmpfs.includes(flag)) ||
      !["rw", "noexec", "nosuid", "nodev", "size=16m", "uid=1000", "gid=1000"].every(flag => tempTmpfs.includes(flag)) ||
      !mountsSafe ||
      (Array.isArray(host.Binds) && host.Binds.length !== 0) ||
      (Array.isArray(host.Mounts) && host.Mounts.length !== 0) ||
      (Array.isArray(host.Devices) && host.Devices.length !== 0) ||
      (Array.isArray(host.DeviceRequests) && host.DeviceRequests.length !== 0) ||
      !nofile || nofile.Soft !== 256 || nofile.Hard !== 256 ||
      !fsize || fsize.Soft !== MAX_FILE_BYTES * 8 || fsize.Hard !== MAX_FILE_BYTES * 8 ||
      !core || core.Soft !== 0 || core.Hard !== 0) {
    throw new Error("worker_sandbox_policy_not_enforced");
  }
  return true;
}

export async function runSandboxJob(input = {}) {
  const keys = Reflect.ownKeys(input);
  const descriptors = Object.getOwnPropertyDescriptors(input);
  const allowed = ["image", "workspace", "profile", "signal", "expectedWorkspaceDigest"];
  if (Object.getPrototypeOf(input) !== Object.prototype ||
      keys.length < 3 || keys.length > 5 ||
      keys.some(key => typeof key !== "string" || !allowed.includes(key) ||
        !descriptors[key]?.enumerable || !Object.hasOwn(descriptors[key], "value")) ||
      !["image", "workspace", "profile"].every(key => Object.hasOwn(descriptors, key))) {
    throw new Error("worker_sandbox_request_invalid");
  }
  const values = Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
  const { image, workspace, profile, signal, expectedWorkspaceDigest } = values;
  if (expectedWorkspaceDigest !== undefined &&
      (typeof expectedWorkspaceDigest !== "string" || !/^[a-f0-9]{64}$/.test(expectedWorkspaceDigest))) {
    throw new Error("worker_sandbox_workspace_digest_invalid");
  }
  if (signal !== undefined && !(signal instanceof AbortSignal)) {
    throw new Error("worker_sandbox_signal_invalid");
  }
  if (signal?.aborted) throw new Error("worker_execution_aborted:before_snapshot");
  if (typeof image !== "string" || !/^[A-Za-z0-9._/:@-]{1,255}$/.test(image) ||
      typeof profile !== "string" || !Object.hasOwn(PROFILES, profile)) throw new Error("worker_sandbox_profile_not_allowlisted");
  const selected = PROFILES[profile];
  const snapshot = await snapshotWorkspace(workspace);
  if (signal?.aborted) {
    await rm(snapshot.path, { recursive: true, force: true });
    throw new Error("worker_execution_aborted:after_snapshot");
  }
  if (profile === "node-static" && !snapshot.names.includes("index.mjs")) {
    await rm(snapshot.path, { recursive: true, force: true });
    throw new Error("worker_static_entrypoint_missing");
  }
  if (profile === "node-tests" && !snapshot.names.some(name => /\.test\.mjs$/.test(name))) {
    await rm(snapshot.path, { recursive: true, force: true });
    throw new Error("worker_test_files_missing");
  }

  let payload;
  try {
    payload = await buildWorkspacePayload(snapshot.path);
    if (expectedWorkspaceDigest !== undefined && payload.digest !== expectedWorkspaceDigest) {
      throw new Error("worker_workspace_attestation_mismatch");
    }
    if (signal?.aborted) throw new Error("worker_execution_aborted:before_container_create");
  } catch (error) {
    await rm(snapshot.path, { recursive: true, force: true });
    throw error;
  }

  const name = "rivercloud-worker-" + randomBytes(12).toString("hex");
  let containerId = null;
  let containerCreateAttempted = false;
  let result;
  let operationError = null;
  let cleanupError = null;
  const startedAt = Date.now();
  try {
    const inspectedImage = requireDockerSuccess(
      await runDocker(["image", "inspect", "--format", "{{.Id}}", image], { signal }),
      "image_inspect"
    );
    if (!/^sha256:[a-f0-9]{64}$/.test(inspectedImage)) throw new Error("worker_image_id_invalid");
    const createArgs = [
      "create", "--name", name, "--network", "none", "--ipc", "private", "--read-only",
      "--tmpfs", "/workspace:rw,noexec,nosuid,nodev,size=8m,mode=700,uid=1000,gid=1000",
      "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=16m,mode=700,uid=1000,gid=1000",
      "--shm-size=16m", "--cap-drop=ALL", "--security-opt=no-new-privileges",
      "--memory=128m", "--memory-swap=128m", "--cpus=0.25", "--pids-limit=64",
      "--ulimit", "nofile=256:256", "--ulimit", "fsize=8388608:8388608",
      "--ulimit", "core=0:0", "--log-opt", "max-size=1m", "--log-opt", "max-file=1",
      "--user", "1000:1000", "--workdir", "/workspace", "--entrypoint", "node",
      inspectedImage, "-e", "setInterval(() => {}, 1000)"
    ];
    containerCreateAttempted = true;
    const createdId = requireDockerSuccess(await runDocker(createArgs, { signal }), "container_create");
    if (!/^[a-f0-9]{12,64}$/.test(createdId)) throw new Error("worker_container_id_invalid");
    containerId = createdId;
    const beforeStart = requireDockerSuccess(await runDocker(["inspect", containerId], { signal }), "container_inspect_before_start");
    let inspected;
    try { inspected = JSON.parse(beforeStart)[0]; } catch { throw new Error("worker_container_inspect_invalid"); }
    verifyContainerPolicy(inspected);
    requireDockerSuccess(await runDocker(["start", containerId], { signal }), "container_start");
    const afterStart = requireDockerSuccess(await runDocker(["inspect", containerId], { signal }), "container_inspect_after_start");
    try { inspected = JSON.parse(afterStart)[0]; } catch { throw new Error("worker_container_inspect_invalid"); }
    verifyContainerPolicy(inspected);

    const loaded = await runDocker(
      ["exec", "-i", "--user", "1000:1000", containerId, "node", "-e", WORKSPACE_LOADER],
      { input: payload.json, timeoutMs: 15_000, maxOutputBytes: 4096, signal }
    );
    requireDockerSuccess(loaded, "workspace_load");

    const execution = await runDocker(
      ["exec", "--user", "1000:1000", containerId, "node", ...selected.args],
      { timeoutMs: selected.timeoutMs, maxOutputBytes: MAX_OUTPUT_BYTES, signal }
    );
    if (execution.error) throw new Error("worker_docker_unavailable:container_exec:" + execution.error.code);
    const timedOut = execution.timedOut;
    const aborted = execution.aborted;
    const output = execution.stdout + execution.stderr;
    result = Object.freeze({
      ok: !timedOut && !aborted && execution.code === 0,
      profile,
      imageId: inspectedImage,
      exitCode: timedOut || aborted ? null : execution.code,
      timedOut,
      aborted,
      outputDigest: createHash("sha256").update(output).digest("hex"),
      workspaceDigest: payload.digest,
      outputBytes: execution.outputBytes,
      outputTruncated: execution.outputTruncated,
      files: snapshot.files,
      workspaceBytes: snapshot.bytes,
      durationMs: Date.now() - startedAt
    });
  } catch (error) {
    operationError = error;
  } finally {
    if (containerCreateAttempted) {
      try { await removeContainer(containerId || name); }
      catch { cleanupError = new Error("worker_container_cleanup_failed"); }
    }
    try { await rm(snapshot.path, { recursive: true, force: true }); }
    catch { cleanupError ??= new Error("worker_snapshot_cleanup_failed"); }
  }
  if (cleanupError && operationError) {
    throw new AggregateError([operationError, cleanupError], "worker_cleanup_failed");
  }
  if (cleanupError) throw cleanupError;
  if (operationError) throw operationError;
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , image, workspace, profile] = process.argv;
  if (process.argv.length !== 5) {
    console.error("Usage: node worker-sandbox.mjs <local-image> <private-workspace> <node-static|node-tests>");
    process.exitCode = 2;
  } else {
    try {
      const result = await runSandboxJob({ image, workspace, profile });
      console.log(JSON.stringify(result));
      if (!result.ok) process.exitCode = 1;
    } catch (error) {
      console.error("RiverCloud sandbox failed:", error.message);
      process.exitCode = 1;
    }
  }
}
