import { executeTool, listTools } from "./toolRegistry.mjs";

export function isToolInvocation(body) {
  return Boolean(body && typeof body === "object" && body.toolInvocation && typeof body.toolInvocation === "object" && !Array.isArray(body.toolInvocation));
}

export function dispatchToolInvocation(invocation) {
  if (!invocation || typeof invocation !== "object" || Array.isArray(invocation)) {
    return { status: 400, body: { error: "Invalid tool invocation." } };
  }
  if (invocation.action === "list") return { status: 200, body: { tools: listTools() } };
  const toolResult = executeTool(invocation.name, invocation.args, { permissions: ["read"] });
  return { status: toolResult.ok ? 200 : 400, body: { toolResult } };
}
