import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createPersistentLedger } from "../lib/riverFactory/persistentLedger.mjs";
import { enqueueTask } from "../lib/riverFactory/worker.mjs";

const root = process.cwd();
const token = "ci-integration-token-at-least-32-characters";
const processes = [];
const temp = await mkdtemp(join(tmpdir(), "river-worker-e2e-"));

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise(resolveClose => server.close(resolveClose));
  return port;
}

function startNode(file, env) {
  const child = spawn(process.execPath, [file], {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk.toString(); });
  child.stderr.on("data", chunk => { output += chunk.toString(); });
  child.outputText = () => output;
  processes.push(child);
  return child;
}

async function waitFor(label, check, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    for (const child of processes) {
      if (child.exitCode !== null) throw new Error(label + ": child exited (" + child.exitCode + ")\n" + child.outputText());
    }
    try {
      const value = await check();
      if (value) return value;
    } catch (error) { lastError = error; }
    await delay(250);
  }
  throw new Error("Timed out waiting for " + label + (lastError ? ": " + lastError.message : ""));
}

const realModel = process.env.RIVER_E2E_REAL_MODEL === "1";
const modelServer = realModel ? null : createServer(async (req, res) => {
  for await (const _chunk of req) {}
  const body = JSON.stringify({ choices: [{ message: { content: "Job completato dal modello simulato RiverSSAI. Verifica: worker AI attivo." } }] });
  res.writeHead(200, { "content-type": "application/json", "content-length": Buffer.byteLength(body) });
  res.end(body);
});
if (modelServer) {
  modelServer.listen(0, "127.0.0.1");
  await once(modelServer, "listening");
}
const modelPort = modelServer?.address().port;
const apiPort = await freePort();
const ledgerPath = join(temp, "commander-ledger.jsonl");
const baseEnv = {
  PGHOST: process.env.PGHOST || "127.0.0.1",
  PGPORT: process.env.PGPORT || "5432",
  PGDATABASE: process.env.PGDATABASE || "rivercore",
  PGUSER: process.env.PGUSER || "rivercore",
  PGPASSWORD: process.env.PGPASSWORD || "rivercore-ci-password",
  RIVER_AI_ADMIN_TOKEN: token,
  RIVER_AI_LOCAL_URL: process.env.RIVER_AI_LOCAL_URL || ("http://127.0.0.1:" + modelPort + "/v1/chat/completions"),
  RIVER_AI_LOCAL_MODEL: process.env.RIVER_AI_LOCAL_MODEL || "river-test-model"
};

try {
  const api = startNode("server/river-ai-standalone.mjs", { ...baseEnv, PORT: String(apiPort) });
  const apiBase = "http://127.0.0.1:" + apiPort;
  await waitFor("RiverSSAI API health", async () => {
    const response = await fetch(apiBase + "/health");
    return response.ok;
  });

  const ssaiWorker = startNode("server/river-ai-worker.mjs", baseEnv);
  await waitFor("RiverSSAI worker startup", async () => ssaiWorker.outputText().includes("RiverSSAI worker online"));

  const commander = startNode("lib/riverFactory/workerService.mjs", {
    RIVER_WORKER_LEDGER: ledgerPath,
    RIVER_WORKER_ADAPTER: resolve(root, "lib/riverFactory/adapters/riverSsaiHttpAdapter.mjs"),
    RIVER_WORKER_IDLE_MS: "100",
    RIVER_WORKER_LOCK_TIMEOUT_MS: "10000",
    RIVER_SSAI_BASE_URL: apiBase,
    RIVER_SSAI_ADMIN_TOKEN: token
  });
  await waitFor("RiverCommander worker startup", async () => commander.outputText().length >= 0);

  const task = {
    id: "river-e2e-" + Date.now(),
    title: "Verifica integrazione RiverCommander e RiverSSAI",
    description: "Conferma che il worker SSAI riceva e completi un job end-to-end.",
    agentKey: "nova",
    priority: 1
  };
  const admitted = await enqueueTask(ledgerPath, task);
  assert.equal(admitted.status, "queued");

  const ledger = await createPersistentLedger(ledgerPath);
  const completed = await waitFor("Commander ledger completion", async () => {
    await ledger.refresh();
    return ledger.get(task.id).find(event => event.type === "worker_done" && event.status === "completed");
  }, 120000);
  assert.equal(completed.result.execution, "river-ssai");
  assert.ok(completed.result.jobId);
  assert.equal(typeof completed.result.result.answer, "string");
  assert.ok(completed.result.result.answer.trim().length > 20);

  const db = await import("pg");
  const pool = new db.default.Pool(baseEnv);
  try {
    const result = await pool.query("SELECT status, agent_key, result FROM river_ai_jobs WHERE id=$1", [completed.result.jobId]);
    assert.equal(result.rows[0]?.status, "succeeded");
    assert.equal(result.rows[0]?.agent_key, "nova");
    assert.equal(typeof result.rows[0]?.result?.answer, "string");
    assert.ok(result.rows[0].result.answer.trim().length > 20);
  } finally {
    await pool.end();
  }

  console.log(JSON.stringify({
    ok: true,
    commander: "completed",
    riverSsai: "succeeded",
    jobId: completed.result.jobId,
    taskId: task.id,
    evidence: "Commander durable ledger + RiverSSAI PostgreSQL job row"
  }));
} finally {
  for (const child of processes.reverse()) {
    if (child.exitCode === null) child.kill("SIGTERM");
  }
  await Promise.all(processes.map(child => new Promise(resolveExit => {
    if (child.exitCode !== null) return resolveExit();
    const timeout = setTimeout(() => { child.kill("SIGKILL"); resolveExit(); }, 5000);
    child.once("exit", () => { clearTimeout(timeout); resolveExit(); });
  })));
  if (modelServer) await new Promise(resolveClose => modelServer.close(resolveClose));
  await rm(temp, { recursive: true, force: true });
}
