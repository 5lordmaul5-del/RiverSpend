import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { createOidcTokenVerifier } from "./oidc-jwt.mjs";

const issuer = "https://issuer.example.test";
const audience = "rivercloud-streaming-jwks-test";
const now = Date.now();
const nowSeconds = Math.floor(now / 1000);
const keyPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = {
  ...keyPair.publicKey.export({ format: "jwk" }),
  kid: "rivercloud-stream-test-key",
  use: "sig",
  alg: "RS256"
};
const jwks = { keys: [jwk] };

function makeToken() {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: jwk.kid, typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iss: issuer,
    sub: "stream-test-actor",
    aud: audience,
    iat: nowSeconds,
    exp: nowSeconds + 300
  })).toString("base64url");
  const input = header + "." + payload;
  return input + "." + sign("RSA-SHA256", Buffer.from(input), keyPair.privateKey).toString("base64url");
}

function chunksOf(buffer, chunkSize) {
  const chunks = [];
  for (let offset = 0; offset < buffer.length; offset += chunkSize) {
    chunks.push(new Uint8Array(buffer.subarray(offset, Math.min(offset + chunkSize, buffer.length))));
  }
  return chunks;
}

function streamResponse(chunks, { contentLength, track = {} } = {}) {
  let index = 0;
  const body = new ReadableStream({
    pull(controller) {
      track.pulls = (track.pulls || 0) + 1;
      if (index < chunks.length) controller.enqueue(chunks[index++]);
      else controller.close();
    },
    cancel(reason) {
      track.cancelled = true;
      track.cancelReason = reason;
    }
  }, { highWaterMark: 0 });
  const headers = new Headers();
  if (contentLength !== undefined) headers.set("content-length", String(contentLength));
  return {
    ok: true,
    redirected: false,
    headers,
    body,
    track,
    text() {
      track.textCalled = true;
      throw new Error("response.text() must not be used for bounded metadata");
    }
  };
}

function createVerifier(fetchImpl) {
  return createOidcTokenVerifier({ issuer, audience, fetchImpl, now: () => now, cacheTtlMs: 5000 });
}

function discoveryBytes() {
  return Buffer.from(JSON.stringify({ issuer, jwks_uri: issuer + "/jwks" }));
}
function jwksBytes() {
  return Buffer.from(JSON.stringify(jwks));
}

test("RC-166 streams discovery and JWKS in bounded chunks without calling response.text()", async () => {
  const discovery = streamResponse(chunksOf(discoveryBytes(), 7), { contentLength: discoveryBytes().length });
  const keys = streamResponse(chunksOf(jwksBytes(), 11), { contentLength: jwksBytes().length });
  const responses = [discovery, keys];
  let calls = 0;
  const verify = createVerifier(async (_url, options) => {
    assert.equal(options.redirect, "error");
    return responses[calls++];
  });

  const claims = await verify(makeToken());
  assert.equal(claims.sub, "stream-test-actor");
  assert.equal(calls, 2);
  assert.equal(discovery.track.textCalled, undefined);
  assert.equal(keys.track.textCalled, undefined);
  assert.ok(discovery.track.pulls > 1);
  assert.ok(keys.track.pulls > 1);
});

test("RC-166 rejects oversized declared Content-Length before consuming JWKS", async () => {
  const discoveryBytesValue = discoveryBytes();
  const discovery = streamResponse(chunksOf(discoveryBytesValue, 32), { contentLength: discoveryBytesValue.length });
  const track = {};
  const oversized = streamResponse([new Uint8Array([0x7b])], { contentLength: 262145, track });
  const responses = [discovery, oversized];
  let calls = 0;
  const verify = createVerifier(async () => responses[calls++]);

  await assert.rejects(verify(makeToken()), /oidc_metadata_size_invalid/);
  assert.equal(track.pulls || 0, 0);
  assert.equal(track.cancelled, true);
});

test("RC-166 enforces the streamed byte ceiling even when Content-Length is smaller than the body", async () => {
  const discoveryBytesValue = discoveryBytes();
  const discovery = streamResponse(chunksOf(discoveryBytesValue, 64), { contentLength: discoveryBytesValue.length });
  const track = {};
  const oversized = streamResponse([
    new Uint8Array(262144),
    new Uint8Array([0x7b, 0x7d])
  ], { contentLength: 1, track });
  const responses = [discovery, oversized];
  let calls = 0;
  const verify = createVerifier(async () => responses[calls++]);

  await assert.rejects(verify(makeToken()), /oidc_metadata_size_invalid/);
  assert.equal(track.cancelled, true);
  assert.equal(track.pulls, 2);
});

test("RC-166 caps zero-byte and tiny-chunk streams to prevent chunk-count memory exhaustion", async () => {
  const discoveryBytesValue = discoveryBytes();
  const discovery = streamResponse(chunksOf(discoveryBytesValue, 64), { contentLength: discoveryBytesValue.length });
  const track = {};
  const endlessShape = streamResponse(Array.from({ length: 4097 }, () => new Uint8Array(0)), { contentLength: 0, track });
  const responses = [discovery, endlessShape];
  let calls = 0;
  const verify = createVerifier(async () => responses[calls++]);

  await assert.rejects(verify(makeToken()), /oidc_metadata_chunk_count_invalid/);
  assert.equal(track.cancelled, true);
  assert.equal(track.pulls, 4097);
});

test("RC-166 rejects malformed Content-Length without reading the response body", async () => {
  const discoveryBytesValue = discoveryBytes();
  const discovery = streamResponse(chunksOf(discoveryBytesValue, 64), { contentLength: discoveryBytesValue.length });
  const track = {};
  const malformed = streamResponse([new Uint8Array([0x7b])], { contentLength: "1, 1", track });
  const responses = [discovery, malformed];
  let calls = 0;
  const verify = createVerifier(async () => responses[calls++]);

  await assert.rejects(verify(makeToken()), /oidc_metadata_size_invalid/);
  assert.equal(track.pulls || 0, 0);
  assert.equal(track.cancelled, true);
});


function jwksFor(pair, kid) {
  return { keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid, use: "sig", alg: "RS256" }] };
}

function tokenFor(pair, kid, sub, issuedAtMs) {
  const issuedAt = Math.floor(issuedAtMs / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", kid, typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iss: issuer, sub, aud: audience, iat: issuedAt, exp: issuedAt + 300
  })).toString("base64url");
  const input = header + "." + payload;
  return input + "." + sign("RSA-SHA256", Buffer.from(input), pair.privateKey).toString("base64url");
}

function createRotatingFetch(sequence, { delayMs = 0 } = {}) {
  let discoveryCalls = 0;
  let jwksCalls = 0;
  const fetchImpl = async (url, options) => {
    assert.equal(options.redirect, "error");
    if (url === issuer + "/.well-known/openid-configuration") {
      discoveryCalls++;
      return new Response(JSON.stringify({ issuer, jwks_uri: issuer + "/jwks" }), { status: 200 });
    }
    if (url === issuer + "/jwks") {
      const index = jwksCalls++;
      const value = sequence[Math.min(index, sequence.length - 1)];
      if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
      return new Response(JSON.stringify(value), { status: 200 });
    }
    throw new Error("unexpected OIDC URL: " + url);
  };
  return {
    fetchImpl,
    get discoveryCalls() { return discoveryCalls; },
    get jwksCalls() { return jwksCalls; }
  };
}

test("RC-167 refreshes JWKS once when a new kid appears and then reuses the rotated cache", async () => {
  const oldPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const newPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const oldKid = "rivercloud-old-key";
  const newKid = "rivercloud-new-key";
  const fetcher = createRotatingFetch([
    jwksFor(oldPair, oldKid),
    { keys: [jwksFor(oldPair, oldKid).keys[0], jwksFor(newPair, newKid).keys[0]] }
  ]);
  const clock = Date.now();
  const verify = createOidcTokenVerifier({
    issuer, audience, fetchImpl: fetcher.fetchImpl, now: () => clock, cacheTtlMs: 300000
  });

  assert.equal((await verify(tokenFor(oldPair, oldKid, "old-actor", clock))).sub, "old-actor");
  assert.equal((await verify(tokenFor(newPair, newKid, "new-actor", clock))).sub, "new-actor");
  assert.equal(fetcher.jwksCalls, 2);
  assert.equal(fetcher.discoveryCalls, 2);
  assert.equal((await verify(tokenFor(newPair, newKid, "new-actor-2", clock))).sub, "new-actor-2");
  assert.equal(fetcher.jwksCalls, 2, "the refreshed key set must be cached");
});

test("RC-167 refreshes a same-kid key replacement after signature mismatch and rejects the retired key", async () => {
  const oldPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const newPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const reusedKid = "rivercloud-rotated-key-id";
  let clock = Date.now();
  const fetcher = createRotatingFetch([
    jwksFor(oldPair, reusedKid),
    jwksFor(newPair, reusedKid)
  ]);
  const verify = createOidcTokenVerifier({
    issuer, audience, fetchImpl: fetcher.fetchImpl, now: () => clock, cacheTtlMs: 300000
  });

  const oldToken = tokenFor(oldPair, reusedKid, "retired-actor", clock);
  const newToken = tokenFor(newPair, reusedKid, "current-actor", clock);
  assert.equal((await verify(oldToken)).sub, "retired-actor");
  assert.equal((await verify(newToken)).sub, "current-actor");
  assert.equal(fetcher.jwksCalls, 2, "signature mismatch must trigger one refresh");

  clock += 5001;
  await assert.rejects(verify(oldToken), /oidc_signature_invalid/);
  assert.equal(fetcher.jwksCalls, 3, "retired key must be checked against refreshed JWKS");
  assert.equal((await verify(newToken)).sub, "current-actor");
  assert.equal(fetcher.jwksCalls, 3);
});

test("RC-167 cache expiry fetches a new JWKS and no longer accepts a removed key", async () => {
  const oldPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const newPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const oldKid = "rivercloud-expiring-old-key";
  const newKid = "rivercloud-expiring-new-key";
  let clock = Date.now();
  const fetcher = createRotatingFetch([
    jwksFor(oldPair, oldKid),
    jwksFor(newPair, newKid)
  ]);
  const verify = createOidcTokenVerifier({
    issuer, audience, fetchImpl: fetcher.fetchImpl, now: () => clock, cacheTtlMs: 1000
  });
  const oldToken = tokenFor(oldPair, oldKid, "removed-actor", clock);
  const newToken = tokenFor(newPair, newKid, "current-actor", clock);

  assert.equal((await verify(oldToken)).sub, "removed-actor");
  clock += 1001;
  await assert.rejects(verify(oldToken), /oidc_signing_key_unknown/);
  assert.equal(fetcher.jwksCalls, 3, "expired cache is replaced; unknown-kid refresh is bounded");
  assert.equal((await verify(newToken)).sub, "current-actor");
  assert.equal(fetcher.jwksCalls, 3);
});

test("RC-167 concurrent unknown-kid requests share one forced JWKS refresh", async () => {
  const oldPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const newPair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const oldKid = "rivercloud-concurrent-old-key";
  const newKid = "rivercloud-concurrent-new-key";
  const fetcher = createRotatingFetch([
    jwksFor(oldPair, oldKid),
    { keys: [jwksFor(oldPair, oldKid).keys[0], jwksFor(newPair, newKid).keys[0]] }
  ], { delayMs: 5 });
  const clock = Date.now();
  const verify = createOidcTokenVerifier({
    issuer, audience, fetchImpl: fetcher.fetchImpl, now: () => clock, cacheTtlMs: 300000
  });
  const token = tokenFor(newPair, newKid, "concurrent-actor", clock);

  const claims = await Promise.all(Array.from({ length: 12 }, () => verify(token)));
  assert.equal(claims.length, 12);
  assert.ok(claims.every(value => value.sub === "concurrent-actor"));
  assert.equal(fetcher.jwksCalls, 2, "initial load and one shared forced refresh only");
  assert.equal(fetcher.discoveryCalls, 2);
});
