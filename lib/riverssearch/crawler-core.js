const BLOCKED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
]);

function isPrivateIPv4(host) {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

function isBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (isPrivateIPv4(host)) return true;
  // IPv6 literals are conservatively rejected in this first crawler foundation.
  if (host.includes(":")) return true;
  return false;
}

export function normalizeCrawlUrl(input, allowedHosts) {
  let url;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, reason: "unsupported_scheme" };
  if (url.username || url.password) return { ok: false, reason: "embedded_credentials" };
  if (url.port && url.port !== "80" && url.port !== "443") return { ok: false, reason: "nonstandard_port" };
  if (isBlockedHost(url.hostname)) return { ok: false, reason: "blocked_host" };

  const allowed = new Set((allowedHosts || []).map((host) => String(host).toLowerCase().replace(/^www\./, "")));
  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!allowed.has(hostname)) return { ok: false, reason: "host_not_allowlisted" };

  url.hash = "";
  url.hostname = hostname;
  return { ok: true, url: url.toString() };
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function cleanText(value) {
  return decodeEntities(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

export function parseHtmlDocument(html, pageUrl) {
  const source = String(html || "");
  const title = cleanText(source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
  const descriptionTag = source.match(/<meta\b(?=[^>]*\bname\s*=\s*["']description["'])(?=[^>]*\bcontent\s*=\s*["']([^"']*)["'])[^>]*>/i);
  const description = decodeEntities(descriptionTag?.[1] || "");
  const canonicalTag = source.match(/<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])(?=[^>]*\bhref\s*=\s*["']([^"']*)["'])[^>]*>/i);
  let canonicalUrl = pageUrl;
  if (canonicalTag?.[1]) {
    try {
      const candidate = new URL(decodeEntities(canonicalTag[1]), pageUrl);
      if (candidate.protocol === "https:" || candidate.protocol === "http:") canonicalUrl = candidate.toString();
    } catch {}
  }

  const withoutNoise = source
    .replace(/<(script|style|noscript|svg|nav|footer|header)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--([\s\S]*?)-->/g, " ");
  const bodyMatch = withoutNoise.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const text = cleanText(bodyMatch?.[1] || withoutNoise).slice(0, 100_000);
  let language = "";
  try {
    language = source.match(/<html\b[^>]*\blang\s*=\s*["']([^"']+)/i)?.[1]?.toLowerCase() || "";
  } catch {}
  return { title, description, canonicalUrl, language, text };
}

export function contentFingerprint(text) {
  // Stable lightweight duplicate key; cryptographic hashing is performed by the storage layer.
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 512);
}
