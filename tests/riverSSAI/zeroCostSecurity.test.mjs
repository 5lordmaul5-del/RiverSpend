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

test("RiverSSAI uses local Ollama by default and enables Groq only with an explicit server key", () => {
  assert.match(runtime, /http:\/\/127\.0\.0\.1:11434/);
  assert.match(runtime, /GROQ_API_KEY = process\.env\.GROQ_API_KEY \|\| ""/);
  assert.match(runtime, /if \(GROQ_API_KEY\)/);
  assert.match(runtime, /provider: "ollama", model: MODEL, fallback: true/);
  assert.match(compose, /GROQ_API_KEY: \$\{GROQ_API_KEY:-\}/);
  assert.match(compose, /ollama:/);
  assert.match(compose, /127\.0\.0\.1:8787:8787/);
  assert.doesNotMatch(compose, /11434:\s*11434/);
});

test("RiverSSAI supports the local Termux PostgreSQL variables and bounded model timeout", () => {
  assert.match(runtime, /process\.env\.PGHOST/);
  assert.match(runtime, /process\.env\.PGPORT/);
  assert.match(runtime, /process\.env\.PGDATABASE/);
  assert.match(runtime, /process\.env\.PGUSER/);
  assert.match(runtime, /process\.env\.PGPASSWORD/);
  assert.match(runtime, /RIVER_AI_PROVIDER_TIMEOUT_MS/);
  assert.match(runtime, /AbortSignal\.timeout\(PROVIDER_TIMEOUT_MS\)/);
});

test("RiverSSAI readiness supports both Ollama and llama.cpp local servers", () => {
  assert.match(runtime, /\/api\/tags/);
  assert.match(runtime, /\/health/);
  assert.match(runtime, /llama\.cpp's OpenAI-compatible server/);
});
