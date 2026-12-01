import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runWorkerLoop } from "./worker.mjs";

export async function loadWorkerAdapter(adapterPath) {
  if (typeof adapterPath !== "string" || adapterPath.trim() === "") throw new Error("worker adapter path required");
  const adapter = await import(pathToFileURL(resolve(adapterPath)).href);
  if (typeof adapter.runTask !== "function") throw new Error("worker adapter must export runTask(task)");
  return adapter;
}

export async function startWorkerService({ ledgerPath, adapter, signal, idleMs = 1000, lockTimeoutMs = 300000 } = {}) {
  if (!ledgerPath) throw new Error("worker ledger path required");
  if (!adapter || typeof adapter.runTask !== "function") throw new Error("worker adapter with runTask required");
  return runWorkerLoop({ ledgerPath, runTask: adapter.runTask, signal, idleMs, lockTimeoutMs });
}

export async function startWorkerServiceFromEnv({ env = process.env, signal } = {}) {
  const ledgerPath = env.RIVER_WORKER_LEDGER;
  const adapterPath = env.RIVER_WORKER_ADAPTER;
  if (!ledgerPath) throw new Error("RIVER_WORKER_LEDGER is required");
  if (!adapterPath) throw new Error("RIVER_WORKER_ADAPTER is required");
  const adapter = await loadWorkerAdapter(adapterPath);
  const idleMs = env.RIVER_WORKER_IDLE_MS === undefined ? 1000 : Number(env.RIVER_WORKER_IDLE_MS);
  const lockTimeoutMs = env.RIVER_WORKER_LOCK_TIMEOUT_MS === undefined ? 300000 : Number(env.RIVER_WORKER_LOCK_TIMEOUT_MS);
  if (!Number.isInteger(idleMs) || idleMs < 0) throw new Error("RIVER_WORKER_IDLE_MS must be a non-negative integer");
  if (!Number.isInteger(lockTimeoutMs) || lockTimeoutMs <= 0) throw new Error("RIVER_WORKER_LOCK_TIMEOUT_MS must be a positive integer");
  return startWorkerService({ ledgerPath, adapter, signal, idleMs, lockTimeoutMs });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const result = await startWorkerServiceFromEnv({ signal: controller.signal });
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write((error?.stack ?? String(error)) + "\n");
    process.exitCode = 1;
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}
