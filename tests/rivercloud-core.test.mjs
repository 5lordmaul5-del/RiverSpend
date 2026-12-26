import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";

async function freePort() {
  return await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

test("RiverCloud Core exposes health and dependency-aware readiness", async (t) => {
  const port = await freePort();
  const child = spawn(process.execPath, ["server/rivercloud-core.mjs"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(port),
      POSTGRES_HOST: "127.0.0.1",
      POSTGRES_PORT: "1",
      REDIS_HOST: "127.0.0.1",
      REDIS_PORT: "1",
      OBJECT_STORAGE_HOST: "127.0.0.1",
      OBJECT_STORAGE_PORT: "1"
    },
    stdio: "ignore"
  });
  t.after(() => child.kill("SIGTERM"));

  const base = `http://127.0.0.1:${port}`;
  let health;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (child.exitCode !== null) throw new Error("RiverCloud Core exited before listening");
    try {
      health = await fetch(`${base}/health`);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  assert.ok(health, "server should start");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), {
    ok: true,
    service: "RiverCloud Core",
    status: "alive",
    mode: "local-lab"
  });

  const readiness = await fetch(`${base}/ready`);
  assert.equal(readiness.status, 503);
  const payload = await readiness.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.status, "dependencies_unavailable");
  assert.deepEqual(payload.checks, {
    postgres: false,
    redis: false,
    objectStorage: false
  });

  const missing = await fetch(`${base}/not-a-route`);
  assert.equal(missing.status, 404);
});
