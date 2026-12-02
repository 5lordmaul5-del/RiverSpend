import { createPublicKey, verify as verifySignature } from "node:crypto";
import { TextDecoder } from "node:util";
import { rejectDuplicateObjectKeys } from "./json-duplicate-keys.mjs";

const MAX_TOKEN_BYTES = 16_384;
const MAX_JWKS_BYTES = 262_144;
const MAX_JWKS_KEYS = 32;
const MAX_METADATA_CHUNKS = 4096;
const MAX_CLOCK_SKEW_SECONDS = 30;
const MAX_TOKEN_LIFETIME_SECONDS = 12 * 60 * 60;

function fail(code) { throw new Error(code); }
function parseJsonObject(raw, code) {
  try {
    rejectDuplicateObjectKeys(raw);
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) fail(code);
    return value;
  } catch { fail(code); }
}
function decodeJsonPart(part, code) {
  if (typeof part !== "string" || !/^[A-Za-z0-9_-]+$/.test(part)) fail(code);
  let bytes, raw;
  try {
    bytes = Buffer.from(part, "base64url");
    if (bytes.toString("base64url") !== part) fail(code);
    raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch { fail(code); }
  return parseJsonObject(raw, code);
}
function validateIssuerUrl(value) {
  if (typeof value !== "string" || !value || value !== value.trim() || value.length > 2048) fail("oidc_issuer_invalid");
  let url;
  try { url = new URL(value); } catch { fail("oidc_issuer_invalid"); }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.search || url.hash) fail("oidc_issuer_invalid");
  return url;
}
function validateJwks(jwks) {
  if (!jwks || typeof jwks !== "object" || Array.isArray(jwks) || Object.getPrototypeOf(jwks) !== Object.prototype ||
      !Array.isArray(jwks.keys) || jwks.keys.length < 1 || jwks.keys.length > MAX_JWKS_KEYS) fail("oidc_jwks_invalid");
  return jwks.keys;
}
function audienceMatches(value, expected) {
  if (typeof expected !== "string" || !expected || expected.length > 512) return false;
  if (typeof value === "string") return value === expected;
  if (!Array.isArray(value) || value.length < 1 || value.length > 10) return false;
  if (value.some(item => typeof item !== "string" || !item || item.length > 512) || new Set(value).size !== value.length) return false;
  return value.includes(expected);
}

export function verifyOidcIdToken(token, { issuer, audience, jwks, now = Date.now(), clockSkewSeconds = MAX_CLOCK_SKEW_SECONDS } = {}) {
  validateIssuerUrl(issuer);
  if (typeof audience !== "string" || !audience || audience.length > 512) fail("oidc_audience_invalid");
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(clockSkewSeconds) || clockSkewSeconds < 0 || clockSkewSeconds > 120) fail("oidc_clock_invalid");
  if (typeof token !== "string" || Buffer.byteLength(token, "utf8") > MAX_TOKEN_BYTES) fail("oidc_token_size_invalid");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !part)) fail("oidc_token_invalid");
  const header = decodeJsonPart(parts[0], "oidc_header_invalid");
  const allowedHeaderKeys = new Set(["alg", "kid", "typ"]);
  if (Object.keys(header).length < 2 || Object.keys(header).length > 3 ||
      Object.keys(header).some(key => !allowedHeaderKeys.has(key))) fail("oidc_header_invalid");
  if (header.alg !== "RS256") fail("oidc_algorithm_unsupported");
  if ((header.typ !== undefined && header.typ !== "JWT") ||
      typeof header.kid !== "string" || !header.kid || header.kid.length > 256 || /[\r\n\0]/.test(header.kid)) fail("oidc_header_invalid");

  const keys = validateJwks(jwks);
  const matches = keys.filter(key => key && typeof key === "object" && key.kid === header.kid);
  if (matches.length === 0) fail("oidc_signing_key_unknown");
  if (matches.length !== 1) fail("oidc_signing_key_ambiguous");
  const jwk = matches[0];
  const privateFields = ["d", "p", "q", "dp", "dq", "qi", "oth", "k"];
  if (jwk.kty !== "RSA" || (jwk.use !== undefined && jwk.use !== "sig") ||
      (jwk.alg !== undefined && jwk.alg !== "RS256") ||
      (jwk.key_ops !== undefined && (!Array.isArray(jwk.key_ops) || jwk.key_ops.length !== 1 || jwk.key_ops[0] !== "verify")) ||
      privateFields.some(field => Object.hasOwn(jwk, field)) ||
      typeof jwk.n !== "string" || typeof jwk.e !== "string") fail("oidc_signing_key_invalid");
  let modulus, exponent;
  try {
    modulus = Buffer.from(jwk.n, "base64url");
    exponent = Buffer.from(jwk.e, "base64url");
    if (modulus.toString("base64url") !== jwk.n || exponent.toString("base64url") !== jwk.e ||
        modulus.length < 256 || exponent.length < 1 || exponent.length > 4) fail("oidc_signing_key_invalid");
  } catch { fail("oidc_signing_key_invalid"); }
  let publicKey;
  try { publicKey = createPublicKey({ key: { kty: "RSA", n: jwk.n, e: jwk.e }, format: "jwk" }); }
  catch { fail("oidc_signing_key_invalid"); }
  let signature;
  try {
    signature = Buffer.from(parts[2], "base64url");
    if (!signature.length || signature.toString("base64url") !== parts[2]) fail("oidc_signature_invalid");
  } catch { fail("oidc_signature_invalid"); }
  let signatureValid = false;
  try { signatureValid = verifySignature("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1], "ascii"), publicKey, signature); }
  catch { signatureValid = false; }
  if (!signatureValid) fail("oidc_signature_invalid");

  const claims = decodeJsonPart(parts[1], "oidc_claims_invalid");
  const nowSeconds = Math.floor(now / 1000);
  if (claims.iss !== issuer || typeof claims.sub !== "string" || !claims.sub.trim() ||
      claims.sub.length > 256 || /[\u0000-\u001f\u007f]/.test(claims.sub)) fail("oidc_subject_or_issuer_invalid");
  if (!audienceMatches(claims.aud, audience)) fail("oidc_audience_mismatch");
  if (Array.isArray(claims.aud) && claims.aud.length > 1 && claims.azp !== audience) fail("oidc_authorized_party_invalid");
  if (claims.azp !== undefined && claims.azp !== audience) fail("oidc_authorized_party_invalid");
  if (!Number.isSafeInteger(claims.exp) || !Number.isSafeInteger(claims.iat) ||
      claims.exp <= nowSeconds - clockSkewSeconds || claims.iat > nowSeconds + clockSkewSeconds ||
      claims.exp <= claims.iat || claims.exp - claims.iat > MAX_TOKEN_LIFETIME_SECONDS) fail("oidc_time_window_invalid");
  if (claims.nbf !== undefined && (!Number.isSafeInteger(claims.nbf) || claims.nbf > nowSeconds + clockSkewSeconds)) fail("oidc_not_before_invalid");
  return claims;
}

function cancelResponseBody(response) {
  try {
    const cancellation = response?.body?.cancel?.();
    if (cancellation && typeof cancellation.catch === "function") void cancellation.catch(() => {});
  } catch {}
}
function cancelReader(reader) {
  try {
    const cancellation = reader.cancel();
    if (cancellation && typeof cancellation.catch === "function") void cancellation.catch(() => {});
  } catch {}
}

async function fetchBoundedJson(fetchImpl, url, maxBytes) {
  let response;
  try {
    response = await fetchImpl(url, { method: "GET", headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(3000) });
  } catch { fail("oidc_metadata_unavailable"); }
  if (!response || response.ok !== true || response.redirected === true ||
      !response.body || typeof response.body.getReader !== "function") {
    cancelResponseBody(response);
    fail("oidc_metadata_unavailable");
  }

  let contentLength;
  try { contentLength = response.headers?.get?.("content-length") ?? null; }
  catch {
    cancelResponseBody(response);
    fail("oidc_metadata_unavailable");
  }
  if (contentLength !== null) {
    if (typeof contentLength !== "string" || contentLength.length > 15 || !/^\d+$/.test(contentLength)) {
      cancelResponseBody(response);
      fail("oidc_metadata_size_invalid");
    }
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength > maxBytes) {
      cancelResponseBody(response);
      fail("oidc_metadata_size_invalid");
    }
  }

  let reader;
  try { reader = response.body.getReader(); }
  catch {
    cancelResponseBody(response);
    fail("oidc_metadata_unavailable");
  }
  if (!reader || typeof reader.read !== "function") {
    cancelResponseBody(response);
    fail("oidc_metadata_unavailable");
  }

  // Allocate only the configured ceiling. Never accumulate an unbounded response.text()
  // or an attacker-controlled number of tiny stream chunks.
  const bytes = Buffer.allocUnsafe(maxBytes);
  let size = 0, chunkCount = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (!item || typeof item !== "object") fail("oidc_metadata_unavailable");
      if (item.done) break;
      if (!(item.value instanceof Uint8Array)) fail("oidc_metadata_invalid");
      chunkCount++;
      if (chunkCount > MAX_METADATA_CHUNKS) {
        cancelReader(reader);
        fail("oidc_metadata_chunk_count_invalid");
      }
      if (item.value.byteLength > maxBytes - size) {
        cancelReader(reader);
        fail("oidc_metadata_size_invalid");
      }
      bytes.set(item.value, size);
      size += item.value.byteLength;
    }
  } catch (error) {
    if (error?.message === "oidc_metadata_size_invalid" ||
        error?.message === "oidc_metadata_chunk_count_invalid" ||
        error?.message === "oidc_metadata_invalid") throw error;
    fail("oidc_metadata_unavailable");
  } finally {
    try { reader.releaseLock(); } catch {}
  }

  let raw;
  try { raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)); }
  catch { fail("oidc_metadata_invalid"); }
  return parseJsonObject(raw, "oidc_metadata_invalid");
}

export function createOidcTokenVerifier({ issuer, audience, fetchImpl = globalThis.fetch, now = Date.now, cacheTtlMs = 300_000 } = {}) {
  const issuerUrl = validateIssuerUrl(issuer);
  if (typeof audience !== "string" || !audience || audience.length > 512) fail("oidc_audience_invalid");
  if (typeof fetchImpl !== "function" || typeof now !== "function" ||
      !Number.isSafeInteger(cacheTtlMs) || cacheTtlMs < 1000 || cacheTtlMs > 3600000) fail("oidc_verifier_options_invalid");
  const discoveryBase = issuer.endsWith("/") ? issuer : issuer + "/";
  const discoveryUrl = new URL(".well-known/openid-configuration", discoveryBase).toString();
  let cache = null, pending = null, lastForcedRefresh = -Infinity;

  async function loadJwks(force = false) {
    const currentTime = now();
    if (!force && cache && currentTime < cache.expiresAt) return cache.jwks;
    if (pending) return pending;
    if (force && currentTime - lastForcedRefresh < 5000) fail("oidc_signing_key_unknown");
    if (force) lastForcedRefresh = currentTime;
    pending = (async () => {
      const metadata = await fetchBoundedJson(fetchImpl, discoveryUrl, 32768);
      if (metadata.issuer !== issuer || typeof metadata.jwks_uri !== "string") fail("oidc_discovery_mismatch");
      let jwksUrl;
      try { jwksUrl = new URL(metadata.jwks_uri); } catch { fail("oidc_jwks_uri_invalid"); }
      if (jwksUrl.protocol !== "https:" || !jwksUrl.hostname || jwksUrl.username || jwksUrl.password ||
          jwksUrl.search || jwksUrl.hash || jwksUrl.origin !== issuerUrl.origin) fail("oidc_jwks_uri_invalid");
      const jwks = await fetchBoundedJson(fetchImpl, jwksUrl.toString(), MAX_JWKS_BYTES);
      validateJwks(jwks);
      cache = { jwks, expiresAt: now() + cacheTtlMs };
      return jwks;
    })();
    try { return await pending; } finally { pending = null; }
  }

  return async function verifyToken(token) {
    let currentJwks = await loadJwks(false);
    try { return verifyOidcIdToken(token, { issuer, audience, jwks: currentJwks, now: now() }); }
    catch (error) {
      // A provider can rotate key material while retaining a kid. A signature
      // failure against a cached key therefore gets one bounded, coalesced
      // refresh just like an unknown kid. The shared five-second refresh gate
      // prevents attacker-controlled invalid tokens from causing fetch storms.
      if (!error || !["oidc_signing_key_unknown", "oidc_signature_invalid"].includes(error.message)) throw error;
      currentJwks = await loadJwks(true);
      return verifyOidcIdToken(token, { issuer, audience, jwks: currentJwks, now: now() });
    }
  };
}
