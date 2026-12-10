import test from "node:test";
import assert from "node:assert/strict";
import { createAgentToolRegistry, authorizeAgentToolInvocation } from "../../lib/riverUniverse/agentToolRegistry.mjs";

const NOW = "2026-12-10T12:00:00.000Z";
const principal = {
  subject: "user-123",
  issuer: "river-id",
  scopes: ["ai.tools.lookup"],
  authenticatedAt: "2026-12-10T11:00:00.000Z",
  expiresAt: "2026-12-10T13:00:00.000Z"
};
const grant = {
  subject: "user-123",
  serviceId: "river-ssai",
  scope: "ai.tools.lookup",
  decision: "allow",
  expiresAt: "2026-12-10T12:30:00.000Z"
};
const registry = createAgentToolRegistry({
  agents: [{ id: "river-researcher", allowedTools: ["catalog-lookup"], scopes: ["ai.tools.lookup"], enabled: true }],
  tools: [{ id: "catalog-lookup", serviceId: "river-ssai", requiredScope: "ai.tools.lookup", inputKeys: ["query"], enabled: true }]
});

test("registry exposes immutable metadata and does not execute tools", () => {
  assert.deepEqual(registry.agentIds, ["river-researcher"]);
  assert.deepEqual(registry.toolIds, ["catalog-lookup"]);
  assert.equal(Object.isFrozen(registry.getTool("catalog-lookup").inputKeys), true);
});

test("invocation is authorized only with allowlist, valid identity and explicit Shield grant", () => {
  const result = authorizeAgentToolInvocation({
    registry, agentId: "river-researcher", toolId: "catalog-lookup",
    principal, args: { query: "RiverCloud" }, now: NOW, grants: [grant]
  });
  assert.equal(result.decision, "allow");
  assert.deepEqual(result.invocation.args, { query: "RiverCloud" });
  assert.equal(Object.isFrozen(result.invocation.args), true);
});

test("missing grant, expired session and revoked subject are denied", () => {
  const base = { registry, agentId: "river-researcher", toolId: "catalog-lookup", principal, args: { query: "x" }, now: NOW };
  assert.equal(authorizeAgentToolInvocation(base).decision, "deny");
  assert.equal(authorizeAgentToolInvocation({ ...base, grants: [grant], principal: { ...principal, expiresAt: "2026-12-10T11:30:00.000Z" } }).decision, "deny");
  assert.equal(authorizeAgentToolInvocation({ ...base, grants: [grant], revokedSubjects: ["user-123"] }).decision, "deny");
});

test("unknown tools, disabled agents and unapproved argument keys are denied", () => {
  const base = { registry, agentId: "river-researcher", toolId: "catalog-lookup", principal, args: { query: "x" }, now: NOW, grants: [grant] };
  assert.equal(authorizeAgentToolInvocation({ ...base, toolId: "shell-exec" }).decision, "deny");
  assert.ok(authorizeAgentToolInvocation({ ...base, args: { query: "x", command: "rm -rf /" } }).reasons.includes("unexpected_tool_argument"));
  const disabled = createAgentToolRegistry({
    agents: [{ id: "river-researcher", allowedTools: ["catalog-lookup"], scopes: ["ai.tools.lookup"], enabled: false }],
    tools: [{ id: "catalog-lookup", serviceId: "river-ssai", requiredScope: "ai.tools.lookup", inputKeys: ["query"], enabled: true }]
  });
  assert.ok(authorizeAgentToolInvocation({ ...base, registry: disabled }).reasons.includes("agent_disabled"));
});

test("invalid registry definitions fail closed", () => {
  assert.throws(() => createAgentToolRegistry({
    agents: [{ id: "river-researcher", allowedTools: ["missing-tool"], scopes: [], enabled: true }], tools: []
  }), /invalid_or_duplicate_agent_definition/);
});
