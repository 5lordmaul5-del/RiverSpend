import { RIVER_FACTORY_TEAMS } from "./teamRegistry.mjs";
import { planTask } from "./planner.mjs";
import { transitionWorkItem } from "./workLedger.mjs";

/** Safe orchestration primitive: external execution is injected, never implicit. */
export async function runWorkCycle(item, adapters = {}) {
  const maxAttempts = adapters.maxAttempts ?? 3;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new Error("maxAttempts must be a positive integer");

  const planned = planTask(item);
  if (planned.status !== "ready") {
    return {
      item: transitionWorkItem(item, "blocked", "policy requires explicit approval"),
      reason: "approval_required",
      policy: planned.policy
    };
  }

  let current = transitionWorkItem(item, "planned", "task policy accepted");
  current = transitionWorkItem(current, "assigned", "assigned to " + planned.assignedTeam);
  while (current.attempts < maxAttempts) {
    current = transitionWorkItem(current, "executing", "execution adapter invoked");
    if (!adapters.execute) return { item: transitionWorkItem(current, "blocked", "execution adapter not configured"), reason: "executor_missing" };
    const result = await adapters.execute(current, RIVER_FACTORY_TEAMS);
    current = transitionWorkItem(current, "verifying", "execution result received");
    if (!adapters.verify) return { item: transitionWorkItem(current, "blocked", "verification adapter not configured"), reason: "verifier_missing", result };
    const verification = await adapters.verify(current, result);
    if (verification?.passed) return { item: transitionWorkItem(current, "completed", "acceptance verified"), result, verification };
    if (current.attempts >= maxAttempts) return { item: transitionWorkItem(current, "blocked", "attempt limit reached"), result, verification };
  }
  return { item: current, reason: "attempt_limit" };
}
