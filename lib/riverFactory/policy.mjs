const GUARDED = new Set(["merge","deploy","production_data","credentials","spend","external_cutover"]);
export function classifyAction(action) {
  return GUARDED.has(action) ? "approval_required" : "allowed";
}
export function authorizeAction(action, approval = false) {
  const classification = classifyAction(action);
  return classification === "allowed" || approval === true;
}
export function evaluateTaskPolicy(task) {
  const actions = task?.actions ?? [];
  const guarded = actions.filter((action) => classifyAction(action) === "approval_required");
  return { allowed: guarded.length === 0, approvalRequired: guarded, reason: guarded.length ? "explicit approval required for guarded actions" : "safe development scope" };
}
