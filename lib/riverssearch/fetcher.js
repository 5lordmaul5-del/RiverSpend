import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { normalizeCrawlUrl } from "./crawler-core.js";

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 3;

function publicIPv4(address) {
  if (net.isIP(address) !== 4) return false;
  const [a, b] = address.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) || a >= 224);
}

async function resolvePublicIPv4(hostname, resolver = dns.lookup) {
  const records = await resolver(hostname, { all: true, verbatim: true });
  if (!Array.isArray(records) || records.length === 0) throw new Error("dns_no_addresses");
  // Reject the whole host if any answer is non-public or non-IPv4. This avoids
  // selecting a safe answer while another answer points into a private network.
  if (records.some((record) => !publicIPv4(record.address))) throw new Error("dns_blocked_address");
  return records[0];
}

function requestOnce(url, address, { timeoutMs, maxBytes }) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      error ? reject(error) : resolve(value);
    };

    const request = transport.request(url, {
      method: "GET",
      headers: {
        "user-agent": "RiverSSearchBot/0.1 (+https://riverspend.com/riverssearch)",
        accept: "text/html,application/xhtml+xml;q=0.9",
        "accept-encoding": "identity",
      },
      lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
      servername: url.hostname,
    }, (response) => {
      const status = response.statusCode || 0;
      const location = response.headers.location;
      if ([301, 302, 303, 307, 308].includes(status) && location) {
        response.resume();
        finish(null, { redirect: location, status });
        return;
      }
      const type = String(response.headers["content-type"] || "").toLowerCase();
      if (status < 200 || status >= 300) {
        response.resume();
        finish(new Error("http_status_" + status));
        return;
      }
      if (!type.includes("text/html") && !type.includes("application/xhtml+xml")) {
        response.resume();
        finish(new Error("unsupported_content_type"));
        return;
      }
      const declaredLength = Number(response.headers["content-length"] || 0);
      if (declaredLength > maxBytes) {
        response.destroy();
        finish(new Error("response_too_large"));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on("data", (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          response.destroy(new Error("response_too_large"));
          finish(new Error("response_too_large"));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => finish(null, {
        status,
        contentType: type,
        html: Buffer.concat(chunks).toString("utf8"),
      }));
      response.on("error", (error) => finish(error));
    });

    request.setTimeout(timeoutMs, () => request.destroy(new Error("request_timeout")));
    request.on("error", (error) => finish(error));
    request.end();
  });
}

export async function fetchAllowedHtml(input, allowedHosts, options = {}) {
  const timeoutMs = Math.min(Math.max(options.timeoutMs || TIMEOUT_MS, 1000), 30_000);
  const maxBytes = Math.min(Math.max(options.maxBytes || MAX_BYTES, 1024), MAX_BYTES);
  const resolver = options.resolver || dns.lookup;
  let current = input;

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const normalized = normalizeCrawlUrl(current, allowedHosts);
    if (!normalized.ok) return { ok: false, reason: normalized.reason };
    const url = new URL(normalized.url);
    let address;
    try {
      address = await resolvePublicIPv4(url.hostname, resolver);
    } catch (error) {
      return { ok: false, reason: error.message === "dns_blocked_address" ? "dns_blocked_address" : "dns_resolution_failed" };
    }

    try {
      const result = await requestOnce(url, address, { timeoutMs, maxBytes });
      if (result.redirect) {
        if (redirects === MAX_REDIRECTS) return { ok: false, reason: "too_many_redirects" };
        current = new URL(result.redirect, url).toString();
        continue;
      }
      return { ok: true, url: normalized.url, status: result.status, contentType: result.contentType, html: result.html };
    } catch (error) {
      return { ok: false, reason: error.message === "response_too_large" ? "response_too_large" : error.message === "unsupported_content_type" ? "unsupported_content_type" : error.message.startsWith("http_status_") ? error.message : "fetch_failed" };
    }
  }
  return { ok: false, reason: "too_many_redirects" };
}
