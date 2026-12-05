import { getTeam } from "./teamRegistry.mjs";
import { evaluateTaskPolicy } from "./policy.mjs";
const TEAM_BY_KEYWORD = [
 ["security", "fortress"], ["test", "qa"], ["bug", "fix"], ["integrat", "integrator"], ["deploy", "ops"], ["architect", "architect"]
];
export function assignTask(task) {
 const text = `${task.title} ${task.description ?? ""}`.toLowerCase();
 for (const [keyword, teamId] of TEAM_BY_KEYWORD) if (text.includes(keyword)) return getTeam(teamId);
 return getTeam("builder");
}
export function planTask(task) {
 if (!task?.id || !task?.title) throw new Error("task id and title required");
 const policy = evaluateTaskPolicy(task);
 return { ...task, assignedTeam: assignTask(task).id, policy, status: policy.allowed ? "ready" : "awaiting_approval" };
}
export function planBatch(tasks) {
 const ids = new Set();
 for (const task of tasks) { if (ids.has(task.id)) throw new Error("duplicate task id"); ids.add(task.id); }
 return tasks.map(planTask);
}
