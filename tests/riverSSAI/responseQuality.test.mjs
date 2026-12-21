import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const runtime = await readFile(new URL("../../server/river-ai-standalone.mjs", import.meta.url), "utf8");

test("Nova is instructed to answer completely and distinguish evidence from assumptions", () => {
  assert.match(runtime, /fornire una risposta utile, completa e proporzionata/i);
  assert.match(runtime, /Distingui sempre informazioni di progetto, dati verificati in tempo reale, ipotesi e proposte/i);
  assert.match(runtime, /Se non sai, dillo chiaramente e indica come verificare/i);
});

test("Nova has a configurable bounded response budget", () => {
  assert.match(runtime, /RIVER_AI_MAX_RESPONSE_TOKENS \|\| 1800/);
  assert.match(runtime, /Math\.max\(800, Math\.min\(3000/);
  assert.match(runtime, /\], MAX_RESPONSE_TOKENS\);/);
  assert.match(runtime, /\], MAX_RESPONSE_TOKENS\);\n      agentsUsed = \[requestedAgent\]/);
});

test("team orchestration uses one local-model inference for all selected specialist roles", () => {
  assert.match(runtime, /const activeTeam = team\.slice\(0, 4\)/);
  assert.match(runtime, /const specialistBrief = activeTeam/);
  assert.match(runtime, /IDENTITÀ RUNTIME: provider locale Ollama-compatible, modello configurato /);
  assert.match(runtime, /Non fingere che i ruoli siano modelli separati/);
  assert.match(runtime, /answer = await callLocalModel\(\[/);
  assert.doesNotMatch(runtime, /const reports = await runWithLimit\(team/);
});
