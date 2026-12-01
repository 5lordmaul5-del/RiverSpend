import test from "node:test";
import assert from "node:assert/strict";
import { executeTool, listTools, TOOL_REGISTRY_LIMITS } from "../../lib/riverSSAI/toolRegistry.mjs";

test("registry exposes only the safe preview tool", () => {
  assert.deepEqual(listTools().map(x => x.name), ["text_preview"]);
});
test("rejects unknown tools", () => {
  assert.equal(executeTool("shell", {}, { permissions:["read"] }).code, "TOOL_NOT_FOUND");
});
test("enforces permission", () => {
  assert.equal(executeTool("text_preview", {text:"ok"}, {}).code, "PERMISSION_DENIED");
});
test("rejects malformed input", () => {
  assert.equal(executeTool("text_preview", {text:4}, {permissions:["read"]}).code, "INVALID_ARGS");
});
test("rejects overlong input", () => {
  assert.equal(executeTool("text_preview", {text:"x".repeat(TOOL_REGISTRY_LIMITS.maxInputChars+1)}, {permissions:["read"]}).code, "INPUT_TOO_LARGE");
});
test("returns bounded preview and counts", () => {
  const r=executeTool("text_preview", {text:"ciao mondo"}, {permissions:["read"]});
  assert.equal(r.ok,true);
  assert.deepEqual(r.data,{preview:"ciao mondo",chars:10,words:2});
});
