/**
 * RiverSSAI virtual billion-agent catalog / bounded replica allocator.
 * This is a compact deterministic catalog—not billion running processes.
 * Clones are descriptors allocated on demand, under explicit budgets.
 */
export const DEFAULT_AGENT_CEILING = 1_000_000_000;
export const DEFAULT_SPAWN_LIMIT = 30;

export function parseAgentId(id) {
  const m = /^rsagent-(\d{1,10})$/.exec(String(id));
  if (!m) throw new Error("Invalid virtual agent ID");
  const n = Number(m[1]);
  if (!Number.isSafeInteger(n) || n < 0 || n >= DEFAULT_AGENT_CEILING) throw new Error("Agent ID out of range");
  return n;
}

export function descriptorFor(index, templates = ["planner","builder","reviewer","researcher","tester","guardian"]) {
  if (!Number.isSafeInteger(index) || index < 0 || index >= DEFAULT_AGENT_CEILING) throw new Error("Index out of range");
  const template = templates[index % templates.length];
  const cohort = Math.floor(index / templates.length);
  return Object.freeze({ id: `rsagent-${String(index).padStart(10,"0")}`, index, template, cohort, virtual: true });
}

export function createReplicaBatch({ parentIndex = 0, count = 1, ceiling = DEFAULT_AGENT_CEILING, batchLimit = DEFAULT_SPAWN_LIMIT, templates } = {}) {
  if (!Number.isSafeInteger(parentIndex) || parentIndex < 0 || parentIndex >= ceiling) throw new Error("Invalid parent index");
  if (!Number.isSafeInteger(count) || count < 0 || count > batchLimit) throw new Error("Batch exceeds configured spawn limit");
  const start = parentIndex * batchLimit + 1;
  if (start + count > ceiling) throw new Error("Agent catalog ceiling reached");
  return Array.from({ length: count }, (_, i) => descriptorFor(start + i, templates));
}

export function catalogStats({ ceiling = DEFAULT_AGENT_CEILING, templates = ["planner","builder","reviewer","researcher","tester","guardian"] } = {}) {
  if (!Number.isSafeInteger(ceiling) || ceiling < 1 || ceiling > DEFAULT_AGENT_CEILING) throw new Error("Invalid ceiling");
  return Object.freeze({ ceiling, templateCount: templates.length, allocation: "lazy", liveProcesses: 0, virtualAgents: ceiling, note: "Descriptors are generated on demand; no processes are spawned." });
}
