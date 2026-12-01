import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createPersistentLedger } from "../../lib/riverFactory/persistentLedger.mjs";
import { startAutonomousRuntime } from "../../lib/riverFactory/autonomousRuntime.mjs";
import { enqueueTask, runWorkerOnce, runWorkerLoop } from "../../lib/riverFactory/worker.mjs";

test("durable queue is idempotent and worker processes task once", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-worker-"));
  try {
    const p = join(d, "ledger.jsonl"); let calls = 0;
    assert.equal((await enqueueTask(p, { id: "queue-1", title: "safe task" })).status, "queued");
    assert.equal((await enqueueTask(p, { id: "queue-1", title: "safe task" })).status, "already_queued");
    const runtime = await startAutonomousRuntime({ ledgerPath: p, maxRetries: 0, execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; } });
    assert.equal((await runWorkerOnce({ ledgerPath: p, runTask: runtime })).status, "processed");
    assert.equal((await runWorkerOnce({ ledgerPath: p, runTask: runtime })).status, "idle");
    assert.equal(calls, 1);
    const reopened = await createPersistentLedger(p);
    assert.equal(reopened.get("queue-1").some(event => event.type === "worker_done" && event.status === "completed"), true);
    assert.equal((await enqueueTask(p, { id: "queue-1", title: "safe task" })).status, "already_processed");
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("worker recovers queued task after runtime completion but before worker acknowledgement", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-worker-recovery-"));
  try {
    const p = join(d, "ledger.jsonl"); let calls = 0;
    await enqueueTask(p, { id: "queue-recovery", title: "safe task" });
    const ledger = await createPersistentLedger(p);
    await ledger.append({ id: "queue-recovery", type: "completed", attempt: 0, result: { testsPassed: true, acceptancePassed: true } });
    const runtime = await startAutonomousRuntime({ ledgerPath: p, maxRetries: 0, execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; } });
    const recovered = await runWorkerOnce({ ledgerPath: p, runTask: runtime });
    assert.equal(recovered.status, "processed");
    assert.equal(recovered.result.recovered, true);
    assert.equal(calls, 0);
    assert.equal((await runWorkerOnce({ ledgerPath: p, runTask: runtime })).status, "idle");
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("worker loop processes queued tasks and stops cleanly on abort", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-worker-loop-"));
  try {
    const p = join(d, "ledger.jsonl"); const controller = new AbortController(); let calls = 0;
    await enqueueTask(p, { id: "loop-1", title: "first" });
    await enqueueTask(p, { id: "loop-2", title: "second" });
    const result = await runWorkerLoop({ ledgerPath: p, idleMs: 10, signal: controller.signal, runTask: async task => { calls++; if (calls === 2) controller.abort(); return { status: "completed", taskId: task.id }; } });
    assert.equal(result.status, "stopped");
    assert.equal(result.processed, 2);
    assert.equal(result.errors, 0);
    assert.equal(calls, 2);
  } finally { await rm(d, { recursive: true, force: true }); }
});
