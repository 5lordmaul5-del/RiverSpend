import test from "node:test";
import assert from "node:assert/strict";
import { callWithRescue } from "../server/river-ai-rescue-network.mjs";

const names = [
  "RIVER_AI_RESCUE_ENABLED", "RIVER_AI_RESCUE_ORDER",
  "RIVER_AI_GROQ_API_KEY", "RIVER_AI_GROQ_MODEL", "RIVER_AI_GROQ_URL",
  "RIVER_AI_ANTHROPIC_API_KEY", "RIVER_AI_ANTHROPIC_MODEL", "RIVER_AI_ANTHROPIC_URL",
  "RIVER_AI_OPENAI_API_KEY", "RIVER_AI_OPENAI_MODEL", "RIVER_AI_OPENAI_URL",
  "RIVER_AI_GEMINI_API_KEY", "RIVER_AI_GEMINI_MODEL", "RIVER_AI_GEMINI_URL",
  "RIVER_AI_META_API_KEY", "RIVER_AI_META_MODEL", "RIVER_AI_META_URL"
];
const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
const originalFetch = globalThis.fetch;

function clearConfig() { for (const name of names) delete process.env[name]; }
test.beforeEach(() => { clearConfig(); });
test.after(() => {
  for (const name of names) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  globalThis.fetch = originalFetch;
});

test("uses RiverSSAI local model first and never calls a reserve on success", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ choices: [{ message: { content: "Risposta locale" } }] }), { status: 200 });
  };
  const result = await callWithRescue({ localUrl: "http://ollama/v1/chat/completions", localModel: "local-test", messages: [{ role: "user", content: "ciao" }] });
  assert.equal(result.provider, "local");
  assert.equal(result.fallbackUsed, false);
  assert.equal(calls, 1);
});

test("uses Groq only after local inference fails", async () => {
  process.env.RIVER_AI_RESCUE_ENABLED = "true";
  process.env.RIVER_AI_RESCUE_ORDER = "groq";
  process.env.RIVER_AI_GROQ_API_KEY = "test-key";
  process.env.RIVER_AI_GROQ_MODEL = "test-model";
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls += 1;
    if (String(url).startsWith("http://ollama")) throw new Error("local offline");
    return new Response(JSON.stringify({ choices: [{ message: { content: "Risposta di riserva" } }] }), { status: 200 });
  };
  const result = await callWithRescue({ localUrl: "http://ollama/v1/chat/completions", localModel: "local-test", messages: [{ role: "user", content: "ciao" }] });
  assert.equal(result.provider, "groq");
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.content, "Risposta di riserva");
  assert.equal(calls, 2);
});

test("supports Anthropic Messages API response format", async () => {
  process.env.RIVER_AI_RESCUE_ENABLED = "true";
  process.env.RIVER_AI_RESCUE_ORDER = "anthropic";
  process.env.RIVER_AI_ANTHROPIC_API_KEY = "test-key";
  process.env.RIVER_AI_ANTHROPIC_MODEL = "claude-test";
  let request;
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith("http://ollama")) throw new Error("local offline");
    request = { url, headers: options.headers, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ content: [{ type: "text", text: "Claude reserve" }] }), { status: 200 });
  };
  const result = await callWithRescue({
    localUrl: "http://ollama/v1/chat/completions",
    localModel: "local-test",
    messages: [{ role: "system", content: "regole" }, { role: "user", content: "ciao" }]
  });
  assert.equal(result.provider, "anthropic");
  assert.equal(result.content, "Claude reserve");
  assert.equal(request.headers["x-api-key"], "test-key");
  assert.equal(request.body.system, "regole");
});

test("does not call providers that have no credentials and model configured", async () => {
  process.env.RIVER_AI_RESCUE_ORDER = "groq,openai";
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error("offline"); };
  await assert.rejects(callWithRescue({ localUrl: "http://ollama/v1/chat/completions", localModel: "local-test", messages: [{ role: "user", content: "ciao" }] }));
  assert.equal(calls, 1);
});

test("keeps external providers disabled by default even when credentials exist", async () => {
  process.env.RIVER_AI_GROQ_API_KEY = "test-key";
  process.env.RIVER_AI_GROQ_MODEL = "test-model";
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls += 1;
    if (String(url).startsWith("http://ollama")) throw new Error("local offline");
    throw new Error("external provider must not be called");
  };
  await assert.rejects(
    callWithRescue({ localUrl: "http://ollama/v1/chat/completions", localModel: "local-test", messages: [{ role: "user", content: "ciao" }] }),
    /external rescue is disabled/
  );
  assert.equal(calls, 1);
});
