import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import net from "node:net";
import { fileURLToPath } from "node:url";

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
}

async function freePort() {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitForHealth(url, child) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (child.exitCode !== null) throw new Error("Signals Nova runtime exited during startup.");
    try {
      const response = await fetch(url + "/health");
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Signals Nova runtime did not become healthy.");
}

test("local Signals Nova runtime enforces its token and calls only the local model", async (t) => {
  let receivedModelRequest = null;
  const mockModel = http.createServer(async (req, res) => {
    if (req.url === "/api/tags") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ models: [{ name: "qwen2.5:7b" }] }));
    }
    if (req.url === "/v1/chat/completions" && req.method === "POST") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      receivedModelRequest = JSON.parse(raw);
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ choices: [{ message: { content: "Ciao, sono Nova locale." } }] }));
    }
    res.writeHead(404);
    res.end();
  });
  const modelPort = await listen(mockModel);
  const runtimePort = await freePort();
  const token = "local-signals-test-token-".padEnd(48, "x");
  const runtimePath = fileURLToPath(new URL("../../server/river-ssai-signals.mjs", import.meta.url));
  const child = spawn(process.execPath, [runtimePath], {
    env: {
      ...process.env,
      RIVER_SSAI_SIGNALS_HOST: "127.0.0.1",
      RIVER_SSAI_SIGNALS_PORT: String(runtimePort),
      RIVER_SSAI_SIGNALS_TOKEN: token,
      RIVER_SSAI_LOCAL_URL: "http://127.0.0.1:" + modelPort + "/v1/chat/completions",
      RIVER_SSAI_LOCAL_MODEL: "qwen2.5:7b"
    },
    stdio: ["ignore", "ignore", "pipe"]
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const baseUrl = "http://127.0.0.1:" + runtimePort;

  t.after(async () => {
    child.kill("SIGTERM");
    await new Promise((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", resolve);
      setTimeout(resolve, 1500);
    });
    await new Promise((resolve) => mockModel.close(resolve));
  });

  await waitForHealth(baseUrl, child).catch((error) => {
    throw new Error(error.message + (stderr ? " " + stderr : ""));
  });

  const requestBody = { messages: [{ role: "user", content: "Presentati in una frase." }] };
  const denied = await fetch(baseUrl + "/v1/signals/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(requestBody)
  });
  assert.equal(denied.status, 401);

  const accepted = await fetch(baseUrl + "/v1/signals/chat", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + token
    },
    body: JSON.stringify(requestBody)
  });
  const payload = await accepted.json();
  assert.equal(accepted.status, 200);
  assert.equal(payload.answer, "Ciao, sono Nova locale.");
  assert.equal(payload.provider, "ollama-local");
  assert.equal(payload.agent, "nova");
  assert.equal(payload.memory, "isolated-session-only");
  assert.match(receivedModelRequest.messages[0].content, /sessione è isolata/i);
  assert.equal(receivedModelRequest.model, "qwen2.5:7b");
});
