import { mkdir, readFile, open, chmod, writeFile, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const appendQueues = new Map();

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
      if (i === lines.length - 1 && !trailingNewline) { tornTail = true; break; }
      throw new Error(`corrupt ledger line ${i + 1}: ${error.message}`);
    }
  }
  if (tornTail) {
    const repaired = records.map((record) => JSON.stringify(record)).join("\n") + (records.length ? "\n" : "");
    const tempPath = `${filePath}.repair-${randomUUID()}`;
    await writeFile(tempPath, repaired, { mode: 0o600 });
    const handle = await open(tempPath, "r");
    try { await handle.sync(); } finally { await handle.close(); }
    await rename(tempPath, filePath);
    await chmod(filePath, 0o600);
  }
  return records;
}

export async function createPersistentLedger(filePath) {
  await mkdir(dirname(filePath), { recursive: true });
  const key = resolve(filePath);
  let records = await loadRecords(filePath);
  return {
    records,
    async refresh() { records = await loadRecords(filePath); return records; },
    async append(record) {
      if (!record || typeof record !== "object" || !record.id || !record.type) throw new Error("ledger record requires id and type");
      return serializeAppend(key, async () => {
        records = await loadRecords(filePath);
        const entry = { ...record, timestamp: record.timestamp ?? new Date().toISOString() };
        const line = JSON.stringify(entry) + "\n";
        const handle = await open(filePath, "a", 0o600);
        try { await chmod(filePath, 0o600); await handle.writeFile(line); await handle.sync(); }
        finally { await handle.close(); }
        records.push(entry);
        return entry;
      });
    },
    get(id) { return records.filter((record) => record.id === id); }
  };
}
