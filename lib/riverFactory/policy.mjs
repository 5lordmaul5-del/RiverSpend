const GUARDED_PATTERNS = [
  /\bmerge\b/i,
  /\bdeploy(?:ment)?\b/i,
  /\b(?:production|prod)\b/i,
  /\b(?:live|real)\s+(?:data|database|records)\b/i,
  /\bcredential(?:s)?\b/i,
  /\b(?:spend(?:ing)?|purchase|payment|billing|transfer|withdraw)\b/i,
  /\bcutover\b/i,
  /\b(?:main|master)\s+branch\b/i,
  /\b(?:delete|remove|destroy|erase|wipe|drop|truncate)\b/i,
  /\b(?:force\s*push|overwrite|reset\s+(?:the\s+)?(?:database|repository|branch))\b/i,
  /\b(?:publish|release)\b/i,
  /\b(?:change|modify|disable|enable|rotate|expose)\s+(?:access|permissions?|security|branch\s+protection|secrets?|credentials?)\b/i,
];

const VALID_RISKS = new Set(["low", "medium", "high", "critical"]);

export function classifyAction(action) {
  if (typeof action !== "string" || action.trim() === "") return "approval_required";
  const normalized = action.trim().toLowerCase().replace(/[_-]+/g, " ");
  return GUARDED_PATTERNS.some(pattern => pattern.test(normalized)) ? "approval_required" : "allowed";
}

export function authorizeAction(action, approval = false) {
  const classification = classifyAction(action);
  return classification === "allowed" || approval === true;
}

export function evaluateTaskPolicy(task) {
  if (!task || typeof task !== "object" || Array.isArray(task)) {
    return { allowed: false, approvalRequired: ["invalid task payload"], reason: "explicit approval required for guarded actions" };
  }
  const rawActions = task.actions;
  const actions = rawActions == null ? [] : Array.isArray(rawActions) ? rawActions : [rawActions];
  const rawCriteria = task.acceptanceCriteria;
  const criteria = rawCriteria == null ? [] : Array.isArray(rawCriteria) ? rawCriteria : [rawCriteria];
  // Every free-form field forwarded to RiverSSAI is policy input too. Do not let a
  // safe title hide a guarded instruction in task text, command, or acceptance criteria.
  const optionalText = [task.title, task.description, task.task, task.command]
    .filter(value => value !== undefined && value !== null && (typeof value !== "string" || value.trim() !== ""));
  const signals = [...actions, ...optionalText, ...criteria]
    .filter(value => value !== undefined && value !== null);
  const guarded = signals.filter(action => classifyAction(action) === "approval_required");
  const rawRisk = task.risk;
  const risk = rawRisk == null ? "low" : typeof rawRisk === "string" ? rawRisk.trim().toLowerCase() : "invalid";
  if (!VALID_RISKS.has(risk)) guarded.push("risk: invalid");
  else if (risk !== "low") guarded.push("risk: " + risk);
  return { allowed: guarded.length === 0, approvalRequired: guarded, reason: guarded.length ? "explicit approval required for guarded actions" : "safe development scope" };
}
