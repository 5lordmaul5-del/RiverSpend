import { planTask } from "./planner.mjs";
import { createWorkItem } from "./workLedger.mjs";
import { createPersistentLedger, acquireFileLock, taskLockPath, taskFingerprint } from "./persistentLedger.mjs";
import { resolve } from "node:path";

const taskRuns = new Map();

export async function startAutonomousRuntime({ ledgerPath, execute, repair, maxRetries = 2, taskLockTimeoutMs = 300000 } = {}) {
  if (!ledgerPath || typeof execute !== "function") throw new Error("persistent ledger path and executor required");
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new Error("maxRetries must be a non-negative integer");
  if (!Number.isInteger(taskLockTimeoutMs) || taskLockTimeoutMs <= 0) throw new Error("taskLockTimeoutMs must be positive");
  const ledger = await createPersistentLedger(ledgerPath);
  async function runTask(task) {
    await ledger.refresh();
    const planned = planTask(task);
    const prior = ledger.get(task.id);
    const completion = prior.find((event) => event.type === "completed");
    const priorTaskStart = prior.filter((event) => event.type === "task_started" || event.type === "task_resumed").at(-1);
    const priorFingerprint = priorTaskStart?.taskFingerprint ?? (priorTaskStart?.task ? taskFingerprint(priorTaskStart.task) : null);
    const currentFingerprint = taskFingerprint(task);
    if (completion) {
      if (priorFingerprint && priorFingerprint !== currentFingerprint) return { status: "blocked", reason: "task_id_conflict" };
      return { status: "completed", recovered: true, attempt: completion.attempt, result: completion.result };
    }
    const terminalBlock = prior.find((event) => event.type === "terminal_block");
    if (terminalBlock) return { status: "blocked", reason: "terminal_block", attempts: prior.filter((event) => event.type === "attempt").length, result: terminalBlock.result };
    if (planned.status !== "ready") {
      await ledger.append({ id: task.id, type: "approval_required", task, policy: planned.policy });
      return { status: "blocked", reason: "approval_required", planned };
    }
    const item = createWorkItem({ id: task.id, title: task.title, acceptanceCriteria: task.acceptanceCriteria ?? [], risk: task.risk ?? "low" });
    if (!prior.some((event) => event.type === "task_started" || event.type === "task_resumed")) await ledger.append({ id: item.id, type: "task_started", task, taskFingerprint: currentFingerprint, planned });
    else if (priorFingerprint !== currentFingerprint) await ledger.append({ id: item.id, type: "task_resumed", task, taskFingerprint: currentFingerprint, planned });
    const attemptsAlreadyRecorded = prior.filter((event) => event.type === "attempt").length;
    const maxAttempts = maxRetries + 1;
    if (attemptsAlreadyRecorded >= maxAttempts) {
      const latestFailure = prior.filter((event) => event.type === "failure").at(-1);
      const latestBlocked = prior.filter((event) => event.type === "blocked").at(-1);
      return { status: "blocked", reason: "retry_limit_exceeded", attempts: attemptsAlreadyRecorded, result: latestFailure?.result ?? latestBlocked?.result };
    }
    let last, workingTask = { ...task }, attemptsMade = 0;
    for (let attempt = attemptsAlreadyRecorded; attempt < maxAttempts; attempt++) {
      const attemptPlan = planTask(workingTask);
      if (attemptPlan.status !== "ready") {
        await ledger.append({ id: item.id, type: "approval_required", task: workingTask, policy: attemptPlan.policy, reason: "repair_introduced_guarded_action" });
        return { status: "blocked", reason: "approval_required", planned: attemptPlan, attempts: attemptsAlreadyRecorded + attemptsMade };
      }
      attemptsMade++;
      await ledger.append({ id: item.id, type: "attempt", attempt });
      try { last = await execute({ ...workingTask, attempt, repairContext: workingTask.repairContext }); }
      catch (error) { last = { testsPassed: false, acceptancePassed: false, failure: error?.message ?? String(error), retryable: true }; }
      if (last?.testsPassed === true && last?.acceptancePassed === true) {
        await ledger.append({ id: item.id, type: "completed", attempt, result: last });
        return { status: "completed", attempt, result: last };
      }
      await ledger.append({ id: item.id, type: "failure", attempt, result: last });
      if (last?.retryable === false) {
        await ledger.append({ id: item.id, type: "terminal_block", reason: "non_retryable_failure", attempt, result: last });
        break;
      }
      if (attempt < maxAttempts - 1 && repair) {
        try {
          const repaired = await repair({ task: workingTask, result: last, attempt });
          await ledger.append({ id: item.id, type: "repair", attempt, repaired });
          if (repaired?.retry === false) {
            await ledger.append({ id: item.id, type: "terminal_block", reason: "repair_declined", attempt, result: last, repaired });
            break;
          }
          if (repaired?.updatedTask && typeof repaired.updatedTask === "object") workingTask = { ...workingTask, ...repaired.updatedTask };
          else if (repaired?.repairContext !== undefined) workingTask = { ...workingTask, repairContext: repaired.repairContext };
          else if (repaired?.retry === true) workingTask = { ...workingTask, repairContext: repaired };
        } catch (error) {
          await ledger.append({ id: item.id, type: "repair_error", attempt, failure: error?.message ?? String(error) });
        }
      }
    }
    await ledger.append({ id: item.id, type: "blocked", result: last, attempts: attemptsAlreadyRecorded + attemptsMade });
    return { status: "blocked", result: last, attempts: attemptsAlreadyRecorded + attemptsMade };
  }
  return async function run(task) {
    if (!task?.id) throw new Error("task id required");
    const fingerprint = taskFingerprint(task);
    const lockKey = resolve(ledgerPath) + "::" + task.id;
    const existing = taskRuns.get(lockKey);
    if (existing) {
      if (existing.fingerprint !== fingerprint) return { status: "blocked", reason: "task_id_conflict" };
      return existing.promise;
    }
    const operation = (async () => {
      const release = await acquireFileLock(taskLockPath(ledgerPath, task.id), { timeoutMs: taskLockTimeoutMs });
      try { return await runTask(task); }
      finally { await release(); }
    })();
    const entry = { fingerprint, promise: operation };
    taskRuns.set(lockKey, entry);
    try { return await operation; }
    finally { if (taskRuns.get(lockKey) === entry) taskRuns.delete(lockKey); }
  };
}
