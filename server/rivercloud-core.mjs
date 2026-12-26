import http from "node:http";
import net from "node:net";

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 8780);
const dependencies = {
  postgres: { host: process.env.POSTGRES_HOST || "127.0.0.1", port: Number(process.env.POSTGRES_PORT || 5432) },
  redis: { host: process.env.REDIS_HOST || "127.0.0.1", port: Number(process.env.REDIS_PORT || 6379) },
  objectStorage: { host: process.env.OBJECT_STORAGE_HOST || "127.0.0.1", port: Number(process.env.OBJECT_STORAGE_PORT || 9000) }
};

function tcpCheck({ host, port }, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url || "/", "http://localhost").pathname;
  if (req.method !== "GET") {
    res.setHeader("allow", "GET");
    return send(res, 405, { ok: false, error: "method_not_allowed" });
  }
  if (path === "/health") {
    return send(res, 200, { ok: true, service: "RiverCloud Core", status: "alive", mode: "local-lab" });
  }
  if (path === "/ready") {
    const entries = await Promise.all(Object.entries(dependencies).map(async ([name, target]) => [
      name, await tcpCheck(target)
    ]));
    const checks = Object.fromEntries(entries);
    const ready = Object.values(checks).every(Boolean);
    return send(res, ready ? 200 : 503, {
      ok: ready,
      service: "RiverCloud Core",
      status: ready ? "ready" : "dependencies_unavailable",
      checks,
      note: "TCP reachability only; database authentication, object operations and backup restore are not validated."
    });
  }
  return send(res, 404, { ok: false, error: "not_found" });
});

server.listen(PORT, HOST, () => {
  console.log(`RiverCloud Core local lab listening on ${HOST}:${PORT}`);
});
