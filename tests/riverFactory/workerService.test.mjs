import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadWorkerAdapter, startWorkerService } from "../../lib/riverFactory/workerService.mjs";
import { enqueueTask } from "../../lib/riverFactory/worker.mjs";

test("service wrapper runs a queued task through the injected adapter and stops", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-service-"));
  try {
    const ledgerPath = join(d, "ledger.jsonl");
    const controller = new AbortController();
    await enqueueTask(ledgerPath, { id: "service-task", title: "safe service test" });
    const result = await startWorkerService({
      ledgerPath, signal: controller.signal, idleMs: 0,
      adapter: { runTask: async task => { assert.equal(task.id, "service-task"); controller.abort(); return { status: "completed" }; } }
    });
    assert.equal(result.status, "stopped");
    assert.equal(result.processed, 1);
    assert.equal(result.errors, 0);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("adapter loader rejects modules without a runTask export", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-adapter-"));
  try {
    const p = join(d, "adapter.mjs");
    await writeFile(p, "export const notRunTask = true;\n");
    await assert.rejects(loadWorkerAdapter(p), /must export runTask/);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("service wrapper fails closed when adapter or ledger path is missing", async () => {
  await assert.rejects(startWorkerService({ ledgerPath: "ledger.jsonl" }), /worker adapter/);
  await assert.rejects(startWorkerService({ adapter: { runTask: async () => ({ status: "completed" }) } }), /worker ledger path/);
});
