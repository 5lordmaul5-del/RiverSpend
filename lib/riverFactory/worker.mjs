import { createPersistentLedger, acquireFileLock, queueLockPath, taskFingerprint } from "./persistentLedger.mjs";
import { evaluateTaskPolicy } from "./policy.mjs";

function latestIndex(records, predicate) {
  for (let i = records.length - 1; i >= 0; i--) if (predicate(records[i])) return i;
  return -1;
}

function isCompleted(records) {
  return records.some(record => record.type === "worker_done" && record.status === "completed");
}

function latestBlockIndex(records) {
  return latestIndex(records, record =>
    record.type === "approval_required" ||
    record.type === "worker_blocked" ||
    (record.type === "worker_done" && record.status !== "completed")
  );
}

function hasApprovalBlock(records) {
  return records.some(record => record.type === "approval_required");
}

export async function enqueueTask(ledgerPath, task, { resumeBlocked = false } = {}) {
  if (!ledgerPath || !task?.id || !task?.title) throw new Error("ledger path and task id/title required");
  if (typeof resumeBlocked !== "boolean") throw new Error("resumeBlocked must be boolean");
  const policy = evaluateTaskPolicy(task);
  const ledger = await createPersistentLedger(ledgerPath);
  const release = await acquireFileLock(queueLockPath(ledgerPath, task.id));
  try {
    await ledger.refresh();
    const prior = ledger.get(task.id);
    const incomingFingerprint = taskFingerprint(task);
    const lastQueued = latestIndex(prior, event => event.type === "queued");
    const lastQueuedRecord = lastQueued >= 0 ? prior[lastQueued] : null;
    if (isCompleted(prior)) {
      if (lastQueuedRecord?.task && taskFingerprint(lastQueuedRecord.task) !== incomingFingerprint) return { status: "task_id_conflict" };
      return { status: "already_processed" };
    }
    const existingApproval = prior.find(event => event.type === "approval_required");
    if (existingApproval) return { status: "approval_required", policy: existingApproval.policy };
    const lastBlocked = latestBlockIndex(prior);
    if (lastQueued > lastBlocked) {
      if (lastQueuedRecord?.task && taskFingerprint(lastQueuedRecord.task) !== incomingFingerprint) return { status: "task_id_conflict" };
      return { status: "already_queued" };
    }
    if (lastBlocked >= 0 && !resumeBlocked) return { status: "blocked_requires_resume" };
    if (!policy.allowed) {
      await ledger.append({ id: task.id, type: "approval_required", task, policy });
      return { status: "approval_required", policy };
    }
    const entry = await ledger.append({ id: task.id, type: "queued", task, resumed: lastBlocked >= 0 });
    return { status: lastBlocked >= 0 ? "resumed" : "queued", timestamp: entry.timestamp };
  } finally { await release(); }
}

export async function runWorkerOnce({ ledgerPath, runTask, lockTimeoutMs = 300000 } = {}) {
  if (!ledgerPath || typeof runTask !== "function") throw new Error("ledger path and runTask adapter required");
  if (!Number.isInteger(lockTimeoutMs) || lockTimeoutMs <= 0) throw new Error("lockTimeoutMs must be positive");
  const ledger = await createPersistentLedger(ledgerPath);
  await ledger.refresh();
  const latestQueuedById = new Map();
  for (const event of ledger.all()) if (event.type === "queued") latestQueuedById.set(event.id, event);
  const queued = [...latestQueuedById.values()];
  for (const event of queued) {
    const release = await acquireFileLock(queueLockPath(ledgerPath, event.id), { timeoutMs: lockTimeoutMs });
    try {
      await ledger.refresh();
      const prior = ledger.get(event.id);
      if (isCompleted(prior)) continue;
      if (hasApprovalBlock(prior)) {
        const approval = prior.find(record => record.type === "approval_required");
        return { status: "blocked", taskId: event.id, result: { status: "blocked", reason: "approval_required", policy: approval?.policy } };
      }
      const lastQueuedIndex = latestIndex(prior, record => record.type === "queued");
      const lastBlockedIndex = latestBlockIndex(prior);
      if (lastBlockedIndex >= lastQueuedIndex) continue;
      const queueRecord = prior[lastQueuedIndex];
      if (!queueRecord || queueRecord.type !== "queued") continue;

      const policy = evaluateTaskPolicy(queueRecord.task);
      if (!policy.allowed) {
        await ledger.append({ id: event.id, type: "approval_required", task: queueRecord.task, policy, reason: "worker_policy_recheck" });
        const result = { status: "blocked", reason: "approval_required", policy };
        await ledger.append({ id: event.id, type: "worker_blocked", status: "approval_required", result });
        return { status: "blocked", taskId: event.id, result };
      }

      let result;
      try {
        result = await runTask(queueRecord.task);
      } catch (error) {
        result = { status: "blocked", reason: "worker_adapter_error", failure: error?.message ?? String(error) };
      }
      if (result?.status === "completed") {
        await ledger.append({ id: event.id, type: "worker_done", status: "completed", result });
        return { status: "processed", taskId: event.id, result };
      }
      await ledger.append({ id: event.id, type: "worker_blocked", status: result?.status ?? "unknown", result });
      return { status: "blocked", taskId: event.id, result };
    } finally { await release(); }
  }
  return { status: "idle" };
}

function waitForIdle(ms, signal) {
  return new Promise(resolveWait => {
    if (signal?.aborted) return resolveWait(false);
    let timer;
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    const onAbort = () => { clearTimeout(timer); cleanup(); resolveWait(false); };
    timer = setTimeout(() => { cleanup(); resolveWait(true); }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Durable journal-backed polling worker. Execution and repair remain injected adapters. */
export async function runWorkerLoop({ ledgerPath, runTask, signal, idleMs = 1000, lockTimeoutMs = 300000, onError } = {}) {
  if (!Number.isInteger(idleMs) || idleMs < 0) throw new Error("idleMs must be non-negative");
  const reportError = onError ?? (error => console.error("RiverCommander worker loop error:", error?.message ?? String(error)));
  if (typeof reportError !== "function") throw new Error("onError must be a function");
  let processed = 0, blocked = 0, errors = 0;
  while (!signal?.aborted) {
    try {
      const result = await runWorkerOnce({ ledgerPath, runTask, lockTimeoutMs });
      if (result.status === "processed") processed++;
      else if (result.status === "blocked") { blocked++; await waitForIdle(idleMs, signal); }
      else if (result.status === "idle") await waitForIdle(idleMs, signal);
    } catch (error) {
      errors++;
      try { reportError(error); } catch {}
      await waitForIdle(idleMs, signal);
    }
  }
  return { status: "stopped", processed, blocked, errors };
}
