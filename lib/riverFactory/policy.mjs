const GUARDED_PATTERNS = [
  /\\bmerge\\b/i,
  /\\bdeploy(?:ment)?\\b/i,
  /\\b(?:production|prod)\\b/i,
  /\\b(?:live|real)\\s+(?:data|database|records)\\b/i,
  /\\bcredential(?:s)?\\b/i,
  /\\b(?:spend(?:ing)?|purchase|payment|billing)\\b/i,
  /\\bcutover\\b/i,
  /\\b(?:main|master)\\s+branch\\b/i,
];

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
  const rawActions = task?.actions;
  const actions = rawActions == null ? [] : Array.isArray(rawActions) ? rawActions : [rawActions];
  // Inspect task text too: omitting the structured actions array must not bypass policy.
  const signals = [...actions, task?.title, task?.description].filter(value => value !== undefined && value !== null);
  const guarded = signals.filter(action => classifyAction(action) === "approval_required");
  return { allowed: guarded.length === 0, approvalRequired: guarded, reason: guarded.length ? "explicit approval required for guarded actions" : "safe development scope" };
}
