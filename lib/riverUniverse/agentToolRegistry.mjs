import { evaluateRiverAccess } from "./identityShield.mjs";

const ID = /^[a-z][a-z0-9-]{1,39}$/;
const SCOPE = /^[a-z][a-z0-9._-]{0,63}$/;
const KEY = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;

function plainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function uniqueStrings(value, pattern) {
  return Array.isArray(value) && value.every(item => typeof item === "string" && pattern.test(item)) &&
    new Set(value).size === value.length;
}

/**
 * Builds a metadata-only registry. It never loads or executes tool code.
 * Tool execution belongs to a separately secured server-side adapter.
 */
export function createAgentToolRegistry({ agents = [], tools = [] } = {}) {
  if (!Array.isArray(agents) || !Array.isArray(tools)) throw new TypeError("agents_and_tools_must_be_arrays");

  const toolMap = new Map();
  for (const tool of tools) {
    if (!tool || !ID.test(tool.id ?? "") || !ID.test(tool.serviceId ?? "") ||
        !SCOPE.test(tool.requiredScope ?? "") ||
        !uniqueStrings(tool.inputKeys, KEY) ||
        typeof tool.enabled !== "boolean" || toolMap.has(tool.id)) {
      throw new TypeError("invalid_or_duplicate_tool_definition");
    }
    toolMap.set(tool.id, Object.freeze({
      id: tool.id,
      serviceId: tool.serviceId,
      requiredScope: tool.requiredScope,
      inputKeys: Object.freeze([...tool.inputKeys]),
      enabled: tool.enabled
    }));
  }

  const agentMap = new Map();
  for (const agent of agents) {
    if (!agent || !ID.test(agent.id ?? "") || !uniqueStrings(agent.allowedTools, ID) ||
        !uniqueStrings(agent.scopes, SCOPE) || typeof agent.enabled !== "boolean" ||
        agentMap.has(agent.id) || agent.allowedTools.some(id => !toolMap.has(id))) {
      throw new TypeError("invalid_or_duplicate_agent_definition");
    }
    agentMap.set(agent.id, Object.freeze({
      id: agent.id,
      allowedTools: Object.freeze([...agent.allowedTools]),
      scopes: Object.freeze([...agent.scopes]),
      enabled: agent.enabled
    }));
  }

  return Object.freeze({
    agentIds: Object.freeze([...agentMap.keys()]),
    toolIds: Object.freeze([...toolMap.keys()]),
    getAgent(id) { return agentMap.get(id) ?? null; },
    getTool(id) { return toolMap.get(id) ?? null; }
  });
}

/**
 * Authorizes a proposed invocation only. It does not execute the tool.
 * Every invocation needs both agent allowlisting and River Shield approval.
 */
export function authorizeAgentToolInvocation({
  registry,
  agentId,
  toolId,
  principal,
  args = {},
  now,
  revokedSubjects = [],
  grants = []
} = {}) {
  const reasons = [];
  if (!registry || typeof registry.getAgent !== "function" || typeof registry.getTool !== "function") {
    return Object.freeze({ decision: "deny", reasons: Object.freeze(["invalid_registry"]) });
  }

  const agent = registry.getAgent(agentId);
  const tool = registry.getTool(toolId);
  if (!agent) reasons.push("agent_not_registered");
  else if (!agent.enabled) reasons.push("agent_disabled");
  if (!tool) reasons.push("tool_not_registered");
  else if (!tool.enabled) reasons.push("tool_disabled");
  if (agent && tool && !agent.allowedTools.includes(toolId)) reasons.push("tool_not_allowlisted_for_agent");
  if (!plainObject(args)) reasons.push("invalid_tool_arguments");
  else if (tool && Object.keys(args).some(key => !tool.inputKeys.includes(key))) reasons.push("unexpected_tool_argument");

  if (reasons.length) return Object.freeze({ decision: "deny", reasons: Object.freeze(reasons) });

  const access = evaluateRiverAccess({
    principal,
    serviceId: tool.serviceId,
    requiredScope: tool.requiredScope,
    now,
    revokedSubjects,
    grants
  });
  if (access.decision !== "allow") {
    return Object.freeze({ decision: "deny", reasons: Object.freeze(access.reasons) });
  }

  return Object.freeze({
    decision: "allow",
    reasons: Object.freeze([]),
    invocation: Object.freeze({
      agentId: agent.id,
      toolId: tool.id,
      serviceId: tool.serviceId,
      requiredScope: tool.requiredScope,
      args: Object.freeze({ ...args })
    })
  });
}
