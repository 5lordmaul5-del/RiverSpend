import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const runtime = await readFile(new URL("../../server/river-ai-standalone.mjs", import.meta.url), "utf8");
const webApi = await readFile(new URL("../../pages/api/river-ai/chat.js", import.meta.url), "utf8");

test("Nova is instructed to answer completely and distinguish evidence from assumptions", () => {
  assert.match(runtime, /fornire una risposta utile, completa e proporzionata/i);
  assert.match(runtime, /Distingui sempre informazioni di progetto, dati verificati in tempo reale, ipotesi e proposte/i);
  assert.match(runtime, /Se non sai, dillo chiaramente e indica come verificare/i);
});

test("Nova has a configurable bounded response budget", () => {
  assert.match(runtime, /RIVER_AI_MAX_RESPONSE_TOKENS \|\| 1800/);
  assert.match(runtime, /Math\.max\(800, Math\.min\(3000/);
  assert.match(runtime, /callConfiguredModel\(/);
  assert.match(runtime, /answer = result\.answer/);
  assert.match(runtime, /agentsUsed = \[requestedAgent\]/);
});

test("team orchestration uses one configured-model inference for all selected specialist roles", () => {
  assert.match(runtime, /const activeTeam = team\.slice\(0, 4\)/);
  assert.match(runtime, /const specialistBrief = activeTeam/);
  assert.match(runtime, /async function callConfiguredModel\(/);
  assert.match(runtime, /Non fingere che i ruoli siano modelli separati/);
  assert.match(runtime, /const result = await callConfiguredModel\(\[/);
  assert.doesNotMatch(runtime, /const reports = await runWithLimit\(team/);
});

test("Groq cloud is primary when configured and local Ollama remains the fallback", () => {
  assert.match(runtime, /GROQ_API_KEY = process\.env\.GROQ_API_KEY/);
  assert.match(runtime, /RIVER_AI_GROQ_MODEL \|\| "openai\/gpt-oss-20b"/);
  assert.match(runtime, /provider: "groq", model: GROQ_MODEL, fallback: false/);
  assert.match(runtime, /provider: "ollama", model: MODEL, fallback: true/);
  assert.match(runtime, /providerFallback/);
});

test("RiverSpend web API uses one Groq inference for Nova specialist teams", () => {
  assert.ok(webApi.includes('MODEL_DEFAULT = "openai/gpt-oss-20b"'));
  assert.match(webApi, /const activeTeam = team\.slice\(0, 4\)/);
  assert.match(webApi, /answer = await callModel\(groqKey, model/);
  assert.doesNotMatch(webApi, /const reports = await runWithLimit\(team/);
  assert.doesNotMatch(webApi, /const synthesis = await callModel/);
  assert.match(webApi, /const activeTeam = team\\.slice\\(0, MAX_AGENTS\\)/);\n  assert.doesNotMatch(webApi, /const activeTeam = team\\.slice\\(0, 4\\)/);\n  assert.match(webApi, /maxParallel: 1/);
  assert.doesNotMatch(webApi, /maxParallel: MAX_PARALLEL/);
});
