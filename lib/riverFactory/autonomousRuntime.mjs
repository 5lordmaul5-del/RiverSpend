import { planTask } from "./planner.mjs";
import { createWorkItem } from "./workLedger.mjs";
import { createPersistentLedger } from "./persistentLedger.mjs";

export async function startAutonomousRuntime({ ledgerPath, execute, repair, maxRetries = 2 } = {}) {
  if (!ledgerPath || typeof execute !== "function") throw new Error("persistent ledger path and executor required");
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new Error("maxRetries must be a non-negative integer");
  const ledger = await createPersistentLedger(ledgerPath);
  const activeRuns = new Map();
  async function runTask(task) {
    await ledger.refresh();
    const planned = planTask(task);
    const prior = ledger.get(task.id);
    const completion = prior.find((event) => event.type === "completed");
    if (completion) return { status: "completed", recovered: true, attempt: completion.attempt, result: completion.result };
    if (planned.status !== "ready") {
      await ledger.append({ id: task.id, type: "approval_required", task, policy: planned.policy });
      return { status: "blocked", reason: "approval_required", planned };
    }
    const item = createWorkItem({ id: task.id, title: task.title, acceptanceCriteria: task.acceptanceCriteria ?? [], risk: task.risk ?? "low" });
    if (!prior.some((event) => event.type === "task_started")) await ledger.append({ id: item.id, type: "task_started", task, planned });
    const attemptsAlreadyRecorded = prior.filter((event) => event.type === "attempt").length;
    let last, workingTask = { ...task }, attemptsMade = 0;
    for (let attempt = attemptsAlreadyRecorded; attempt < attemptsAlreadyRecorded + maxRetries + 1; attempt++) {
      attemptsMade++;
      await ledger.append({ id: item.id, type: "attempt", attempt });
      try { last = await execute({ ...workingTask, attempt, repairContext: workingTask.repairContext }); }
      catch (error) { last = { testsPassed: false, acceptancePassed: false, failure: error?.message ?? String(error), retryable: true }; }
      if (last?.testsPassed === true && last?.acceptancePassed === true) {
        await ledger.append({ id: item.id, type: "completed", attempt, result: last });
        return { status: "completed", attempt, result: last };
      }
      await ledger.append({ id: item.id, type: "failure", attempt, result: last });
      if (attempt < attemptsAlreadyRecorded + maxRetries && repair) {
        try {
          const repaired = await repair({ task: workingTask, result: last, attempt });
          await ledger.append({ id: item.id, type: "repair", attempt, repaired });
          if (repaired?.retry === false) break;
          if (repaired?.updatedTask && typeof repaired.updatedTask === "object") workingTask = { ...workingTask, ...repaired.updatedTask };
          else if (repaired?.repairContext !== undefined) workingTask = { ...workingTask, repairContext: repaired.repairContext };
          else if (repaired?.retry === true) workingTask = { ...workingTask, repairContext: repaired };
        } catch (error) {
          await ledger.append({ id: item.id, type: "repair_error", attempt, failure: error?.message ?? String(error) });
        }
      }
    }
    await ledger.append({ id: item.id, type: "blocked", result: last });
    return { status: "blocked", result: last, attempts: attemptsMade };
  }
  return async function run(task) {
    if (!task?.id) throw new Error("task id required");
    if (activeRuns.has(task.id)) return activeRuns.get(task.id);
    const operation = runTask(task);
    activeRuns.set(task.id, operation);
    try { return await operation; }
    finally { if (activeRuns.get(task.id) === operation) activeRuns.delete(task.id); }
  };
}
