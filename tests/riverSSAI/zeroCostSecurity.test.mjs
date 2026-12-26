import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const runtime = await readFile(new URL("../../server/river-ai-standalone.mjs", import.meta.url), "utf8");
const compose = await readFile(new URL("../../infra/river-ai/docker-compose.yml", import.meta.url), "utf8");

test("RiverSSAI refuses to start without a strong server-only admin token", () => {
  assert.match(runtime, /ADMIN_TOKEN\.length < 32/);
  assert.match(runtime, /RIVER_AI_ADMIN_TOKEN of at least 32 characters/);
  assert.match(runtime, /function authorized\(req\)/);
});

test("RiverSSAI defaults to local Ollama and does not route to paid cloud providers", () => {
  assert.match(runtime, /http:\/\/127\.0\.0\.1:11434/);
  assert.doesNotMatch(runtime, /api\.groq\.com|generativelanguage\.googleapis\.com|api\.openai\.com/);
  assert.match(compose, /ollama:/);
  assert.match(compose, /127\.0\.0\.1:8787:8787/);
  assert.doesNotMatch(compose, /11434:\s*11434/);
});
