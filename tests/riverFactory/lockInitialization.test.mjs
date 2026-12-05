import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, writeFile, utimes } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { acquireFileLock } from "../../lib/riverFactory/persistentLedger.mjs";

test("incomplete lock metadata is not reclaimed during the initialization grace period", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-lock-grace-"));
  try {
    const lockPath = join(d, "active.lock");
    await mkdir(lockPath, { mode: 0o700 });
    await writeFile(join(lockPath, "owner.json"), "{");
    const old = new Date(Date.now() - 1500);
    await utimes(lockPath, old, old);
    await assert.rejects(acquireFileLock(lockPath, { timeoutMs: 300 }), /file lock timeout/);
    assert.equal(await import("node:fs/promises").then(fs => fs.stat(lockPath).then(() => true)), true);
  } finally { await rm(d, { recursive: true, force: true }); }
});
