import { planTask } from "./planner.mjs";
import { createWorkItem } from "./workLedger.mjs";
import { createPersistentLedger, acquireFileLock, taskLockPath, taskFingerprint } from "./persistentLedger.mjs";
import { resolve } from "node:path";

const taskRuns = new Map();

function applyRepairToTask(task, repaired) {
  if (!repaired || repaired.retry === false) return { ...task };
  if (repaired.updatedTask && typeof repaired.updatedTask === "object") {
    const updatedTask = { ...task, ...repaired.updatedTask };
    if (updatedTask.id !== task.id) throw new Error("repair cannot change task id");
    return updatedTask;
  }
  if (repaired.repairContext !== undefined) return { ...task, repairContext: repaired.repairContext };
  if (repaired.retry === true) return { ...task, repairContext: repaired };
  return { ...task };
}

function recoverWorkingTask(task, records, taskStartIndex) {
  let workingTask = { ...task };
  for (const event of records.slice(taskStartIndex + 1)) {
    if (event.type === "attempt" && event.taskSnapshot && typeof event.taskSnapshot === "object") {
      workingTask = { ...event.taskSnapshot };
    } else if (event.type === "repair") {
      if (event.taskAfter && typeof event.taskAfter === "object") workingTask = { ...event.taskAfter };
      else workingTask = applyRepairToTask(workingTask, event.repaired); // replay legacy journal entries
    }
  }
  return workingTask;
}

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
    // A terminal block applies only to the exact task revision that produced it.
    // A changed fingerprint is an explicit new revision and must be allowed to resume.
    const latestStartIndex = priorTaskStart ? prior.indexOf(priorTaskStart) : -1;
    const terminalBlock = priorFingerprint === currentFingerprint
      ? prior.slice(latestStartIndex + 1).find((event) => event.type === "terminal_block")
      : null;
    if (terminalBlock) return { status: "blocked", reason: "terminal_block", attempts: prior.filter((event) => event.type === "attempt").length, result: terminalBlock.result };
    if (planned.status !== "ready") {
      await ledger.append({ id: task.id, type: "approval_required", task, policy: planned.policy });
      return { status: "blocked", reason: "approval_required", planned };
    }
    const item = createWorkItem({ id: task.id, title: task.title, acceptanceCriteria: task.acceptanceCriteria ?? [], risk: task.risk ?? "low" });
    if (!prior.some((event) => event.type === "task_started" || event.type === "task_resumed")) await ledger.append({ id: item.id, type: "task_started", task, taskFingerprint: currentFingerprint, planned });
    else if (priorFingerprint !== currentFingerprint) await ledger.append({ id: item.id, type: "task_resumed", task, taskFingerprint: currentFingerprint, planned });

    const records = await ledger.refresh();
    const taskRecords = ledger.get(task.id);
    const latestTaskStart = taskRecords.filter((event) => event.type === "task_started" || event.type === "task_resumed").at(-1);
    const taskStartIndex = taskRecords.indexOf(latestTaskStart);
    // Retry budget belongs to the current task fingerprint/session. A deliberately
    // resumed task with changed content starts a fresh budget; previous attempts
    // remain in the journal for audit but must not exhaust the new revision.
    const attemptsAlreadyRecorded = taskRecords.slice(taskStartIndex + 1).filter((event) => event.type === "attempt").length;
    const maxAttempts = maxRetries + 1;
    if (attemptsAlreadyRecorded >= maxAttempts) {
      const latestFailure = taskRecords.filter((event) => event.type === "failure").at(-1);
      const latestBlocked = taskRecords.filter((event) => event.type === "blocked").at(-1);
      return { status: "blocked", reason: "retry_limit_exceeded", attempts: attemptsAlreadyRecorded, result: latestFailure?.result ?? latestBlocked?.result };
    }
    let last, workingTask = recoverWorkingTask(task, taskRecords, taskStartIndex), attemptsMade = 0;
    for (let attempt = attemptsAlreadyRecorded; attempt < maxAttempts; attempt++) {
      const attemptPlan = planTask(workingTask);
      if (attemptPlan.status !== "ready") {
        await ledger.append({ id: item.id, type: "approval_required", task: workingTask, policy: attemptPlan.policy, reason: "repair_introduced_guarded_action" });
        return { status: "blocked", reason: "approval_required", planned: attemptPlan, attempts: attemptsAlreadyRecorded + attemptsMade };
      }
      attemptsMade++;
      await ledger.append({ id: item.id, type: "attempt", attempt, taskSnapshot: workingTask, taskFingerprint: taskFingerprint(workingTask) });
      try { last = await execute({ ...workingTask, attempt, repairContext: workingTask.repairContext }); }
      catch (error) { last = { testsPassed: false, acceptancePassed: false, failure: error?.message ?? String(error), retryable: error?.retryable !== false }; }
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
          const nextTask = applyRepairToTask(workingTask, repaired);
          await ledger.append({ id: item.id, type: "repair", attempt, repaired, taskBefore: workingTask, taskAfter: nextTask });
          if (repaired?.retry === false) {
            await ledger.append({ id: item.id, type: "terminal_block", reason: "repair_declined", attempt, result: last, repaired });
            break;
          }
          workingTask = nextTask;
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
