import test from "node:test";
import assert from "node:assert/strict";
import { createRiverSsaiHttpAdapter } from "../../lib/riverFactory/adapters/riverSsaiHttpAdapter.mjs";

const JOB_ID = "123e4567-e89b-42d3-a456-426614174000";
const config = {
  baseUrl: "http://127.0.0.1:8787",
  token: "x".repeat(40),
  pollMs: 50,
  timeoutMs: 5000
};

test("Commander submits a task to RiverSSAI and waits for durable completion", async () => {
  const calls = [];
  let reads = 0;
  const adapter = createRiverSsaiHttpAdapter({
    ...config,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (init.method === "POST") return { ok: true, json: async () => ({ job: { id: JOB_ID } }) };
      reads++;
      return { ok: true, json: async () => ({ job: { id: JOB_ID, status: reads === 1 ? "running" : "succeeded", result: { answer: "analisi completata" } } }) };
    },
    sleepImpl: async () => {}
  });
  const result = await adapter.runTask({ id: "commander-1", title: "Analizza il worker", description: "Verifica la coda SSAI", agentKey: "nova", priority: 5 });
  assert.equal(result.status, "completed");
  assert.equal(result.execution, "river-ssai");
  assert.equal(result.jobId, JOB_ID);
  assert.equal(reads, 2);
  assert.equal(calls[0].url, "http://127.0.0.1:8787/v1/jobs");
  assert.equal(JSON.parse(calls[0].init.body).agentKey, "nova");
  assert.equal(calls[0].init.headers.authorization, "Bearer " + config.token);
  assert.equal(calls[1].url, "http://127.0.0.1:8787/v1/jobs/" + JOB_ID);
});

test("dead-letter SSAI jobs are blocked and are not reported as completed", async () => {
  const adapter = createRiverSsaiHttpAdapter({
    ...config,
    fetchImpl: async (_url, init) => init.method === "POST"
      ? { ok: true, json: async () => ({ job: { id: JOB_ID } }) }
      : { ok: true, json: async () => ({ job: { id: JOB_ID, status: "dead_letter", last_error: "model unavailable" } }) }
  });
  const result = await adapter.runTask({ id: "commander-2", title: "Esegui analisi" });
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "river_ssai_dead_letter");
});

test("HTTP authorization failures fail closed without exposing the token", async () => {
  const adapter = createRiverSsaiHttpAdapter({
    ...config,
    fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: "unauthorized" }) })
  });
  const result = await adapter.runTask({ id: "commander-3", title: "Task protetto" });
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "river_ssai_request_failed");
  assert.equal(JSON.stringify(result).includes(config.token), false);
});

test("invalid task data and invalid adapter configuration are rejected", async () => {
  const adapter = createRiverSsaiHttpAdapter({ ...config, fetchImpl: async () => { throw new Error("must not be called"); } });
  assert.equal((await adapter.runTask({ id: "x", title: "" })).reason, "invalid_river_ssai_payload");
  assert.throws(() => createRiverSsaiHttpAdapter({ ...config, token: "short" }), /at least 32 characters/);
  assert.throws(() => createRiverSsaiHttpAdapter({ ...config, baseUrl: "file:///etc/passwd" }), /HTTP\(S\)/);
});
