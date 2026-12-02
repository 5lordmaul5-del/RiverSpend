const VALID = new Set(["queued","planned","assigned","executing","verifying","blocked","completed"]);

export function createWorkItem({
  id,
  title,
  description = "",
  task = "",
  actions = [],
  acceptanceCriteria = [],
  risk = "low"
}) {
  if (!id || typeof title !== "string" || !title.trim()) throw new Error("id and title are required");
  if (!Array.isArray(acceptanceCriteria)) throw new Error("acceptanceCriteria must be an array");
  const normalizedActions = actions == null ? [] : Array.isArray(actions) ? [...actions] : [actions];
  return {
    id,
    title,
    description,
    task,
    actions: normalizedActions,
    acceptanceCriteria: [...acceptanceCriteria],
    risk,
    status: "queued",
    attempts: 0,
    history: [{ status: "queued", at: "created" }]
  };
}

export function transitionWorkItem(item, status, note = "") {
  if (!VALID.has(status)) throw new Error("invalid status");
  const allowed = { queued: ["planned", "blocked"], planned: ["assigned", "blocked"], assigned: ["executing", "blocked"], executing: ["verifying", "blocked"], verifying: ["executing", "completed", "blocked"], blocked: ["queued", "planned"], completed: [] };
  if (!allowed[item.status]?.includes(status)) throw new Error(`transition ${item.status} -> ${status} not allowed`);
  const next = { ...item, status, attempts: item.attempts + (status === "executing" ? 1 : 0), history: [...item.history, { status, note, at: "event" }] };
  return next;
}
