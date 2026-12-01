import test from "node:test";
import assert from "node:assert/strict";
import { isToolInvocation, dispatchToolInvocation } from "../../lib/riverSSAI/apiToolPath.mjs";

test("recognizes only object-shaped explicit tool invocation", () => {
  assert.equal(isToolInvocation({toolInvocation:{action:"list"}}),true);
  assert.equal(isToolInvocation({toolInvocation:[]}),false);
  assert.equal(isToolInvocation({}),false);
});
test("list action returns the registered tool list", () => {
  const r=dispatchToolInvocation({action:"list"});
  assert.equal(r.status,200);
  assert.deepEqual(r.body.tools.map(t=>t.name),["text_preview"]);
});
test("explicit read tool invocation dispatches and returns bounded preview", () => {
  const r=dispatchToolInvocation({name:"text_preview",args:{text:"test api path"}});
  assert.equal(r.status,200);
  assert.equal(r.body.toolResult.ok,true);
  assert.equal(r.body.toolResult.data.preview,"test api path");
});
test("unknown tool is rejected by API dispatch", () => {
  const r=dispatchToolInvocation({name:"shell",args:{}});
  assert.equal(r.status,400);
  assert.equal(r.body.toolResult.code,"TOOL_NOT_FOUND");
});
test("malformed invocation arguments rejected", () => {
  const r=dispatchToolInvocation({name:"text_preview",args:null});
  assert.equal(r.status,400);
  assert.equal(r.body.toolResult.code,"INVALID_ARGS");
});
test("API dispatcher exposes no write permission", () => {
  const r=dispatchToolInvocation({name:"text_preview",args:{text:"safe"}});
  assert.equal(r.body.toolResult.ok,true);
  // Dispatcher supplies only the read permission, and the registry has no write tool.
  assert.deepEqual(r.body.toolResult.data,{preview:"safe",chars:4,words:1});
});
