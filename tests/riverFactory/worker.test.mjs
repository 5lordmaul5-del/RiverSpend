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
    assert.equal((await enqueueTask(p, { id: "queue-1", title: "different task" })).status, "task_id_conflict");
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
    assert.equal(result.blocked, 0);
    assert.equal(result.errors, 0);
    assert.equal(calls, 2);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("blocked queue item requires explicit resume and can complete with a new retry budget", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-worker-resume-"));
  try {
    const p = join(d, "ledger.jsonl");
    await enqueueTask(p, { id: "resume-queue", title: "safe task" });
    let failures = 0;
    const failingRuntime = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 0,
      execute: async () => { failures++; return { testsPassed: false, acceptancePassed: false, failure: "transient" }; }
    });
    const first = await runWorkerOnce({ ledgerPath: p, runTask: failingRuntime });
    assert.equal(first.status, "blocked");
    assert.equal(first.result.status, "blocked");
    assert.equal((await enqueueTask(p, { id: "resume-queue", title: "safe task" })).status, "blocked_requires_resume");
    assert.equal((await runWorkerOnce({ ledgerPath: p, runTask: failingRuntime })).status, "idle");
    const resumed = await enqueueTask(p, { id: "resume-queue", title: "revised task" }, { resumeBlocked: true });
    assert.equal(resumed.status, "resumed");
    let successes = 0;
    const passingRuntime = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 1,
      execute: async () => { successes++; return { testsPassed: true, acceptancePassed: true }; }
    });
    assert.equal((await runWorkerOnce({ ledgerPath: p, runTask: passingRuntime })).status, "processed");
    assert.equal(failures, 1);
    assert.equal(successes, 1);
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get("resume-queue").filter(e => e.type === "worker_blocked").length, 1);
    assert.equal(ledger.get("resume-queue").filter(e => e.type === "worker_done" && e.status === "completed").length, 1);
    assert.equal((await enqueueTask(p, { id: "resume-queue", title: "revised task" }, { resumeBlocked: true })).status, "already_processed");
    assert.equal((await enqueueTask(p, { id: "resume-queue", title: "safe task" }, { resumeBlocked: true })).status, "task_id_conflict");
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("queue refuses guarded task text and keeps approval blocks sticky", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-worker-policy-"));
  try {
    const p = join(d, "ledger.jsonl");
    const blocked = await enqueueTask(p, { id: "guarded-queue", title: "safe task", task: "deploy production release" });
    assert.equal(blocked.status, "approval_required");
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get("guarded-queue").some(event => event.type === "approval_required"), true);
    const safeReplacement = await enqueueTask(p, { id: "guarded-queue", title: "safe task", task: "write unit tests" }, { resumeBlocked: true });
    assert.equal(safeReplacement.status, "approval_required");
    let calls = 0;
    assert.equal((await runWorkerOnce({ ledgerPath: p, runTask: async () => { calls++; return { status: "completed" }; } })).status, "idle");
    assert.equal(calls, 0);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("worker rechecks queued task policy before invoking adapter", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-worker-policy-recheck-"));
  try {
    const p = join(d, "ledger.jsonl");
    const ledger = await createPersistentLedger(p);
    await ledger.append({
      id: "tampered-queue",
      type: "queued",
      task: { id: "tampered-queue", title: "safe task", task: "publish release" }
    });
    let calls = 0;
    const result = await runWorkerOnce({ ledgerPath: p, runTask: async () => { calls++; return { status: "completed" }; } });
    assert.equal(result.status, "blocked");
    assert.equal(result.result.reason, "approval_required");
    assert.equal(calls, 0);
    await ledger.refresh();
    assert.equal(ledger.get("tampered-queue").some(event => event.type === "approval_required" && event.reason === "worker_policy_recheck"), true);
    assert.equal((await enqueueTask(p, { id: "tampered-queue", title: "safe task" }, { resumeBlocked: true })).status, "approval_required");
  } finally { await rm(d, { recursive: true, force: true }); }
});


test("worker loop reports unexpected ledger/runtime errors", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-worker-errors-"));
  try {
    const p = join(d, "ledger.jsonl");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(p, '{"id":"valid","type":"event"}\ninvalid\n{"id":"later","type":"event"}\n');
    const controller = new AbortController();
    let reported = "";
    const result = await runWorkerLoop({
      ledgerPath: p,
      runTask: async () => ({ status: "completed" }),
      idleMs: 0,
      signal: controller.signal,
      onError: error => { reported = error.message; controller.abort(); }
    });
    assert.equal(result.status, "stopped");
    assert.equal(result.errors, 1);
    assert.match(reported, /corrupt ledger line 2/);
  } finally { await rm(d, { recursive: true, force: true }); }
});
