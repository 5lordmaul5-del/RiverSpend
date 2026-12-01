import { createPersistentLedger, acquireFileLock, queueLockPath } from "./persistentLedger.mjs";

export async function enqueueTask(ledgerPath, task) {
  if (!ledgerPath || !task?.id || !task?.title) throw new Error("ledger path and task id/title required");
  const ledger = await createPersistentLedger(ledgerPath);
  const release = await acquireFileLock(queueLockPath(ledgerPath, task.id));
  try {
    await ledger.refresh();
    const prior = ledger.get(task.id);
    if (prior.some((event) => event.type === "worker_done")) return { status: "already_processed" };
    if (prior.some((event) => event.type === "queued")) return { status: "already_queued" };
    const entry = await ledger.append({ id: task.id, type: "queued", task });
    return { status: "queued", timestamp: entry.timestamp };
  } finally { await release(); }
}

export async function runWorkerOnce({ ledgerPath, runTask, lockTimeoutMs = 300000 } = {}) {
  if (!ledgerPath || typeof runTask !== "function") throw new Error("ledger path and runTask adapter required");
  if (!Number.isInteger(lockTimeoutMs) || lockTimeoutMs <= 0) throw new Error("lockTimeoutMs must be positive");
  const ledger = await createPersistentLedger(ledgerPath);
  await ledger.refresh();
  const queued = ledger.all().filter((event) => event.type === "queued");
  for (const event of queued) {
    const release = await acquireFileLock(queueLockPath(ledgerPath, event.id), { timeoutMs: lockTimeoutMs });
    try {
      await ledger.refresh();
      const prior = ledger.get(event.id);
      if (prior.some((record) => record.type === "worker_done")) continue;
      const queueRecord = prior.find((record) => record.type === "queued");
      if (!queueRecord) continue;
      const result = await runTask(queueRecord.task);
      await ledger.append({ id: event.id, type: "worker_done", status: result?.status ?? "unknown", result });
      return { status: "processed", taskId: event.id, result };
    } finally { await release(); }
  }
  return { status: "idle" };
}

function waitForIdle(ms, signal) {
  return new Promise((resolveWait) => {
    if (signal?.aborted) return resolveWait(false);
    let timer;
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    const onAbort = () => { clearTimeout(timer); cleanup(); resolveWait(false); };
    timer = setTimeout(() => { cleanup(); resolveWait(true); }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Durable journal-backed polling worker. Execution and repair remain injected adapters. */
export async function runWorkerLoop({ ledgerPath, runTask, signal, idleMs = 1000, lockTimeoutMs = 300000 } = {}) {
  if (!Number.isInteger(idleMs) || idleMs < 0) throw new Error("idleMs must be non-negative");
  let processed = 0, errors = 0;
  while (!signal?.aborted) {
    try {
      const result = await runWorkerOnce({ ledgerPath, runTask, lockTimeoutMs });
      if (result.status === "processed") processed++;
      else if (result.status === "idle") await waitForIdle(idleMs, signal);
    } catch {
      errors++;
      await waitForIdle(idleMs, signal);
    }
  }
  return { status: "stopped", processed, errors };
}
