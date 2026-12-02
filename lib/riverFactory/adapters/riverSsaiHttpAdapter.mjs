const DEFAULT_POLL_MS = 1000;
const DEFAULT_TIMEOUT_MS = 120000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateBaseUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("RIVER_SSAI_BASE_URL must be a valid URL"); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("RIVER_SSAI_BASE_URL must be an HTTP(S) origin or base path without credentials, query, or fragment");
  }
  return url.toString().replace(/\/$/, "");
}

function boundedInteger(value, name, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(name + " is out of range");
  return value;
}

/**
 * Commander adapter for the independent RiverSSAI durable job queue.
 * A completed result means the RiverSSAI job finished; it is not a claim
 * that code tests or an external acceptance gate passed.
 */
export function createRiverSsaiHttpAdapter({
  baseUrl = process.env.RIVER_SSAI_BASE_URL,
  token = process.env.RIVER_SSAI_ADMIN_TOKEN,
  fetchImpl = globalThis.fetch,
  pollMs = DEFAULT_POLL_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  sleepImpl = ms => new Promise(resolve => setTimeout(resolve, ms)),
  now = () => Date.now()
} = {}) {
  const origin = validateBaseUrl(baseUrl);
  if (typeof token !== "string" || token.length < 32) throw new Error("RIVER_SSAI_ADMIN_TOKEN must contain at least 32 characters");
  if (typeof fetchImpl !== "function") throw new Error("fetch implementation required");
  boundedInteger(pollMs, "pollMs", 50, 30000);
  boundedInteger(timeoutMs, "timeoutMs", 1000, 900000);
  if (typeof sleepImpl !== "function" || typeof now !== "function") throw new Error("sleep and clock adapters required");

  async function request(path, init, deadline) {
    const remaining = deadline - now();
    if (remaining <= 0) throw new Error("river_ssai_timeout");
    const response = await fetchImpl(origin + path, {
      ...init,
      headers: { authorization: "Bearer " + token, accept: "application/json", ...(init?.headers || {}) },
      signal: AbortSignal.timeout(Math.max(1, remaining))
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error("river_ssai_http_" + response.status);
      error.status = response.status;
      throw error;
    }
    return body;
  }

  return {
    async runTask(task) {
      if (!task || typeof task !== "object" || typeof task.id !== "string" || !task.id.trim()) {
        return { status: "blocked", reason: "invalid_commander_task" };
      }
      const agentKey = typeof task.agentKey === "string" ? task.agentKey : "nova";
      const taskText = [task.title, task.description, task.task].filter(value => typeof value === "string" && value.trim()).join("\n\n").slice(0, 12000);
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(agentKey) || !taskText) {
        return { status: "blocked", reason: "invalid_river_ssai_payload" };
      }
      const deadline = now() + timeoutMs;
      try {
        const accepted = await request("/v1/jobs", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ agentKey, task: taskText, priority: Number.isInteger(task.priority) ? Math.max(0, Math.min(1000, task.priority)) : 100 })
        }, deadline);
        const jobId = accepted?.job?.id;
        if (typeof jobId !== "string" || !UUID.test(jobId)) return { status: "blocked", reason: "invalid_river_ssai_job_response" };

        while (now() < deadline) {
          const snapshot = await request("/v1/jobs/" + jobId, { method: "GET" }, deadline);
          const job = snapshot?.job;
          if (!job || job.id !== jobId) return { status: "blocked", reason: "invalid_river_ssai_status_response", jobId };
          if (job.status === "succeeded") {
            return { status: "completed", jobId, agentKey, result: job.result, execution: "river-ssai" };
          }
          if (job.status === "dead_letter") {
            return { status: "blocked", reason: "river_ssai_dead_letter", jobId, lastError: job.last_error || null };
          }
          if (!["queued", "running", "retry_wait"].includes(job.status)) {
            return { status: "blocked", reason: "unknown_river_ssai_job_state", jobId, jobStatus: job.status };
          }
          await sleepImpl(Math.min(pollMs, Math.max(1, deadline - now())));
        }
        return { status: "blocked", reason: "river_ssai_timeout", jobId };
      } catch (error) {
        return { status: "blocked", reason: error?.message === "river_ssai_timeout" ? "river_ssai_timeout" : "river_ssai_request_failed", httpStatus: Number.isInteger(error?.status) ? error.status : undefined };
      }
    }
  };
}

// Worker-service entrypoint: configuration is resolved lazily from its process environment.
let defaultAdapter;
export async function runTask(task) {
  if (!defaultAdapter) defaultAdapter = createRiverSsaiHttpAdapter();
  return defaultAdapter.runTask(task);
}
