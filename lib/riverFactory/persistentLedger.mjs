import { mkdir, readFile, open, chmod, writeFile, rename, rm, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { hostname } from "node:os";

const appendQueues = new Map();
const LOCK_POLL_MS = 25;
const LOCK_INIT_GRACE_MS = 3000;

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function processIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === "EPERM"; }
}

/** Exclusive directory lock. Stale locks are reclaimed only when a same-host owner PID is gone. */
export async function acquireFileLock(lockPath, { timeoutMs = 30000 } = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) throw new Error("lock timeout must be positive");
  await mkdir(dirname(lockPath), { recursive: true });
  const deadline = Date.now() + timeoutMs;
  const token = randomUUID();
  const owner = { pid: process.pid, host: hostname(), token, createdAt: Date.now() };

  while (Date.now() < deadline) {
    try {
      await mkdir(lockPath, { mode: 0o700 });
      try {
        const ownerHandle = await open(resolve(lockPath, "owner.json"), "wx", 0o600);
        try { await ownerHandle.writeFile(JSON.stringify(owner)); await ownerHandle.sync(); }
        finally { await ownerHandle.close(); }
        return async function release() {
          let current;
          try { current = JSON.parse(await readFile(resolve(lockPath, "owner.json"), "utf8")); }
          catch { return; }
          if (current.token !== token) return;
          const releasedPath = lockPath + ".released-" + token;
          try { await rename(lockPath, releasedPath); await rm(releasedPath, { recursive: true, force: true }); }
          catch (error) { if (error.code !== "ENOENT") throw error; }
        };
      } catch (error) {
        try { await rm(lockPath, { recursive: true, force: true }); } catch {}
        if (error.code !== "EEXIST" && error.code !== "ENOENT") throw error;
      }
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      let stale = false;
      try {
        const ownerData = JSON.parse(await readFile(resolve(lockPath, "owner.json"), "utf8"));
        if (ownerData.host === hostname() && !processIsAlive(ownerData.pid)) stale = true;
      } catch (ownerError) {
        if (ownerError.code === "ENOENT" || ownerError instanceof SyntaxError) {
          try { stale = Date.now() - (await stat(lockPath)).mtimeMs > LOCK_INIT_GRACE_MS; }
          catch (statError) { if (statError.code === "ENOENT") continue; }
        }
      }
      if (stale) {
        const quarantine = lockPath + ".stale-" + randomUUID();
        try { await rename(lockPath, quarantine); await rm(quarantine, { recursive: true, force: true }); }
        catch (reclaimError) { if (reclaimError.code !== "ENOENT") await sleep(LOCK_POLL_MS); }
        continue;
      }
      await sleep(LOCK_POLL_MS);
    }
  }
  throw new Error("file lock timeout: " + lockPath);
}

async function serializeAppend(key, operation) {
  const previous = appendQueues.get(key) ?? Promise.resolve();
  const current = previous.then(operation);
  const tail = current.catch(() => {});
  appendQueues.set(key, tail);
  try { return await current; }
  finally { if (appendQueues.get(key) === tail) appendQueues.delete(key); }
}

async function loadRecords(filePath) {
  let raw;
  try { raw = await readFile(filePath, "utf8"); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
  const trailingNewline = raw.endsWith("\n");
  const lines = raw.split("\n");
  if (trailingNewline) lines.pop();
  const records = [];
  let tornTail = false;
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]) continue;
    try { records.push(JSON.parse(lines[i])); }
    catch (error) {
      if (i === lines.length - 1) { tornTail = true; break; }
      throw new Error("corrupt ledger line " + (i + 1) + ": " + error.message);
    }
  }
  if (tornTail || (!trailingNewline && raw.length > 0)) {
    // Normalize a valid unterminated final record before any later append.
    // Rewriting the complete parsed journal prevents the next JSONL append
    // from being concatenated onto the same physical line.
    const repaired = records.map((record) => JSON.stringify(record)).join("\n") + (records.length ? "\n" : "");
    const tempPath = filePath + ".repair-" + randomUUID();
    await writeFile(tempPath, repaired, { mode: 0o600 });
    const handle = await open(tempPath, "r");
    try { await handle.sync(); } finally { await handle.close(); }
    await rename(tempPath, filePath);
    await chmod(filePath, 0o600);
  }
  return records;
}

async function withLedgerLock(key, operation) {
  const release = await acquireFileLock(key + ".append.lock");
  try { return await operation(); }
  finally { await release(); }
}

export async function createPersistentLedger(filePath) {
  await mkdir(dirname(filePath), { recursive: true });
  const key = resolve(filePath);
  let records = await withLedgerLock(key, () => loadRecords(key));
  return {
    records,
    async refresh() { records = await withLedgerLock(key, () => loadRecords(key)); return records; },
    async append(record) {
      if (!record || typeof record !== "object" || !record.id || !record.type) throw new Error("ledger record requires id and type");
      return serializeAppend(key, () => withLedgerLock(key, async () => {
        records = await loadRecords(key);
        const entry = { ...record, timestamp: record.timestamp ?? new Date().toISOString() };
        const line = JSON.stringify(entry) + "\n";
        const handle = await open(key, "a", 0o600);
        try { await chmod(key, 0o600); await handle.writeFile(line); await handle.sync(); }
        finally { await handle.close(); }
        records.push(entry);
        return entry;
      }));
    },
    get(id) { return records.filter((record) => record.id === id); },
    all() { return records; }
  };
}

export function taskLockPath(ledgerPath, taskId) {
  const digest = createHash("sha256").update(String(taskId)).digest("hex");
  return resolve(ledgerPath) + ".task-locks/" + digest;
}

export function queueLockPath(ledgerPath, taskId) {
  const digest = createHash("sha256").update(String(taskId)).digest("hex");
  return resolve(ledgerPath) + ".queue-locks/" + digest;
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined && typeof value[key] !== "function").map(key => [key, canonicalize(value[key])]));
  }
  return value;
}

/** Stable task-content identity for idempotency checks, independent of object key order. */
export function taskFingerprint(task) {
  if (!task || typeof task !== "object") throw new Error("task object required for fingerprint");
  return createHash("sha256").update(JSON.stringify(canonicalize(task))).digest("hex");
}
