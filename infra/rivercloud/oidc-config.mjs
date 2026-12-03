import { readFile, lstat, open } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { isIP } from "node:net";

const REQUIRED_GROUPS = new Set([
  "RiverCloudOwners", "RiverCloudAdmins", "RiverCloudOperators",
  "RiverCloudAuditors", "RiverCloudViewers"
]);
const MAX_ENV_FILE_BYTES = 16_384;
const MAX_ENV_KEYS = 128;
const MAX_LIST_ITEMS = 20;
const PLACEHOLDER = /^(?:CHANGE_ME|REPLACE_ME|YOUR_|<[^>]+>)/i;

function validDnsName(value) {
  if (typeof value !== "string" || value.length < 3 || value.length > 253 || isIP(value)) return false;
  if (value !== value.toLowerCase() || value.endsWith(".")) return false;
  const labels = value.split(".");
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false;
  return !["example", "example.com", "example.org", "example.net", "test", "invalid", "localhost"].some(suffix => value === suffix || value.endsWith("." + suffix));
}

function parseCsv(value, key, errors, max = MAX_LIST_ITEMS) {
  if (typeof value !== "string" || !value.trim()) { errors.push(key + "_required"); return []; }
  const values = value.split(",").map(item => item.trim());
  if (values.length > max || values.some(item => !item) || new Set(values).size !== values.length) {
    errors.push(key + "_list_invalid"); return [];
  }
  return values;
}

function secretIs32ByteBase64(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(value)) return false;
  try { const decoded = Buffer.from(value, "base64"); return decoded.length === 32 && decoded.toString("base64") === value; }
  catch { return false; }
}


function snapshotEnvData(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, errors: ["env_object_required"] };
  try {
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) return { ok: false, errors: ["env_object_invalid"] };
    const keys = Reflect.ownKeys(input);
    if (keys.length > MAX_ENV_KEYS || keys.some(key => typeof key !== "string")) return { ok: false, errors: ["env_object_invalid"] };
    const env = Object.create(null);
    let totalBytes = 0;
    for (const key of keys) {
      if (typeof key !== "string" || !/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(key)) {
        return { ok: false, errors: ["env_object_invalid"] };
      }
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value") ||
          typeof descriptor.value !== "string" || descriptor.value.length > MAX_ENV_FILE_BYTES ||
          /[\r\n\0]/.test(descriptor.value)) {
        return { ok: false, errors: ["env_object_invalid"] };
      }
      const entryBytes = Buffer.byteLength(key, "utf8") + Buffer.byteLength(descriptor.value, "utf8") + 2;
      if (entryBytes > MAX_ENV_FILE_BYTES - totalBytes) {
        return { ok: false, errors: ["env_object_invalid"] };
      }
      totalBytes += entryBytes;
      env[key] = descriptor.value;
    }
    return { ok: true, env };
  } catch {
    return { ok: false, errors: ["env_object_invalid"] };
  }
}

export function validateRiverCloudOidcConfig(env) {
  const errors = [];
  const snapshot = snapshotEnvData(env);
  if (!snapshot.ok) return snapshot;
  env = snapshot.env;
  const domain = env.RIVERCLOUD_DOMAIN;
  if (!validDnsName(domain)) errors.push("domain_invalid_or_placeholder");

  let issuer;
  try {
    issuer = new URL(env.RIVERCLOUD_OIDC_ISSUER_URL);
    if (issuer.protocol !== "https:" || !issuer.hostname || issuer.username || issuer.password || issuer.search || issuer.hash ||
        !validDnsName(issuer.hostname) || issuer.pathname === "" ) errors.push("issuer_url_invalid_or_placeholder");
  } catch { errors.push("issuer_url_invalid_or_placeholder"); }

  const clientId = env.RIVERCLOUD_OIDC_CLIENT_ID;
  if (typeof clientId !== "string" || clientId.length < 3 || clientId.length > 512 || PLACEHOLDER.test(clientId) || /[\r\n\0]/.test(clientId)) errors.push("client_id_invalid");
  const clientSecret = env.RIVERCLOUD_OIDC_CLIENT_SECRET;
  if (typeof clientSecret !== "string" || clientSecret.length < 16 || clientSecret.length > 4096 || PLACEHOLDER.test(clientSecret) || /[\r\n\0]/.test(clientSecret)) errors.push("client_secret_invalid");

  const emailDomains = parseCsv(env.RIVERCLOUD_OIDC_EMAIL_DOMAINS, "email_domains", errors, 20);
  if (emailDomains.some(domain => !validDnsName(domain))) errors.push("email_domains_invalid");
  const allowedGroups = parseCsv(env.RIVERCLOUD_OIDC_ALLOWED_GROUPS, "allowed_groups", errors, 5);
  if (allowedGroups.some(group => !REQUIRED_GROUPS.has(group))) errors.push("allowed_groups_invalid");
  const groupsClaim = env.RIVERCLOUD_OIDC_GROUPS_CLAIM;
  if (typeof groupsClaim !== "string" || !/^[A-Za-z0-9_.-]{1,128}$/.test(groupsClaim)) errors.push("groups_claim_invalid");

  if (!secretIs32ByteBase64(env.RIVERCLOUD_OAUTH2_PROXY_COOKIE_SECRET)) errors.push("cookie_secret_must_be_32_byte_base64");
  if (!secretIs32ByteBase64(env.RIVERCLOUD_ACTOR_PSEUDONYM_SECRET)) errors.push("actor_pseudonym_secret_must_be_32_byte_base64");

  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  return { ok: true, summary: { domain, issuer: issuer.origin + issuer.pathname, allowedGroups: allowedGroups.length, allowedEmailDomains: emailDomains.length, groupsClaim } };
}

export function parseEnvText(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > MAX_ENV_FILE_BYTES) return { ok: false, errors: ["env_file_size_invalid"] };
  const env = Object.create(null);
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) return { ok: false, errors: ["env_line_invalid_" + (i + 1)] };
    const [, key, raw] = match;
    if (Object.hasOwn(env, key)) return { ok: false, errors: ["env_duplicate_key_" + key] };
    let value = raw.trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    else if (value.includes("\"") || value.includes("'")) return { ok: false, errors: ["env_quote_invalid_" + (i + 1)] };
    if (/[\r\n\0]/.test(value)) return { ok: false, errors: ["env_value_invalid_" + (i + 1)] };
    env[key] = value;
  }
  return { ok: true, env };
}

export async function validateEnvFile(filePath) {
  let info;
  try { info = await lstat(filePath); }
  catch { return { ok: false, errors: ["env_file_unavailable"] }; }
  if (!info.isFile() || info.isSymbolicLink()) return { ok: false, errors: ["env_file_not_regular"] };
  let handle;
  // O_NONBLOCK prevents a regular-file-to-FIFO replacement between lstat and
  // open from hanging bootstrap. The opened descriptor is always revalidated.
  const flags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0) | (fsConstants.O_NONBLOCK || 0);
  try { handle = await open(filePath, flags); }
  catch { return { ok: false, errors: ["env_file_not_regular"] }; }
  try {
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile()) return { ok: false, errors: ["env_file_not_regular"] };
    if ((opened.mode & 0o077n) !== 0n) return { ok: false, errors: ["env_file_permissions_not_private"] };
    if (opened.nlink !== 1n) return { ok: false, errors: ["env_file_link_count_invalid"] };
    if (opened.size > BigInt(MAX_ENV_FILE_BYTES)) return { ok: false, errors: ["env_file_size_invalid"] };

    // Read at most the configured ceiling plus one byte. readFile() would
    // trust the earlier stat size and could allocate without bound if the
    // opened file grew concurrently.
    const bytes = Buffer.allocUnsafe(MAX_ENV_FILE_BYTES + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset > MAX_ENV_FILE_BYTES) return { ok: false, errors: ["env_file_size_invalid"] };

    const after = await handle.stat({ bigint: true });
    if (after.dev !== opened.dev || after.ino !== opened.ino || after.size !== opened.size ||
        after.mtimeNs !== opened.mtimeNs || after.ctimeNs !== opened.ctimeNs ||
        BigInt(offset) !== opened.size) {
      return { ok: false, errors: ["env_file_changed_during_read"] };
    }

    let raw;
    try { raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)); }
    catch { return { ok: false, errors: ["env_file_encoding_invalid"] }; }
    const parsed = parseEnvText(raw);
    if (!parsed.ok) return parsed;
    return validateRiverCloudOidcConfig(parsed.env);
  } finally { await handle.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file || process.argv.length !== 3) {
    console.error("Usage: node oidc-config.mjs <private-env-file>");
    process.exitCode = 2;
  } else {
    const result = await validateEnvFile(file);
    if (!result.ok) {
      console.error("RiverCloud configuration validation failed:", result.errors.join(", "));
      process.exitCode = 1;
    } else {
      console.log("RiverCloud configuration validated (secrets not displayed). Domain:", result.summary.domain, "groups:", result.summary.allowedGroups);
    }
  }
}