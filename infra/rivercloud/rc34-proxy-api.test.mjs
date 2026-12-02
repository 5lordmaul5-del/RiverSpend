import test from "node:test";
import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { createProxyApiServer } from "./rc34-proxy-api.mjs";
import { createOidcTokenVerifier, verifyOidcIdToken } from "./oidc-jwt.mjs";

const basePlan = { projectId: "riverspend", branch: "main", target: "staging", commit: "b".repeat(40) };
const groupRoleMap = { operator: "operator", viewer: "viewer", auditor: "auditor", admin: "admin" };
const actorSecret = "test-actor-pseudonym-secret-32-bytes";
const testIssuer = "https://issuer.example.test";
const testAudience = "rivercloud-test-client";
function makeTestToken(subject, groups, issuer = testIssuer) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: issuer, sub: subject, aud: testAudience, iat: now, exp: now + 300, groups: groups.split(",") };
  return "test." + Buffer.from(JSON.stringify(claims)).toString("base64url");
}
async function verifyTestIdentityToken(token) {
  if (typeof token !== "string" || !token.startsWith("test.")) throw new Error("invalid_test_token");
  return JSON.parse(Buffer.from(token.slice(5), "base64url").toString("utf8"));
}

async function withServer(options, run) {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc34-"));
  const server = createProxyApiServer({ actorPseudonymSecret: actorSecret, actorIssuer: testIssuer, oidcAudience: testAudience, groupsClaim: "groups", verifyIdentityToken: verifyTestIdentityToken, storeFile: path.join(root, "state.json"), ...options });
  try {
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, options.host || "127.0.0.1", resolve); });
    const url = "http://127.0.0.1:" + server.address().port;
    await run(url);
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
}

const headers = (user, groups, issuer = testIssuer) => ({ authorization: "Bearer " + makeTestToken(user, groups, issuer), "x-forwarded-user": user, "x-forwarded-groups": groups });

function rawRequest(port, request) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    let response = "";
    socket.setTimeout(3000, () => { socket.destroy(); reject(new Error("raw request timeout")); });
    socket.on("data", chunk => { response += chunk.toString("latin1"); });
    socket.on("end", () => resolve(response));
    socket.on("error", reject);
    socket.on("connect", () => socket.end(request));
  });
}

test("RC-34 fails closed when direct caller is not the configured proxy", async () => {
  await withServer({ trustedProxyAddress: "172.31.250.3" }, async url => {
    const r = await fetch(url + "/api/jobs", { headers: headers("spoofed", "operator") });
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error, "untrusted_proxy");
  });
});

test("RC-37 viewer and auditor may read status but cannot read job details", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const viewer = headers("viewer-1", "viewer");
    const health = await fetch(url + "/api/health", { headers: viewer });
    assert.equal(health.status, 200);
    const healthBody = await health.json();
    assert.equal(healthBody.executionEnabled, false);
    assert.equal("actor" in healthBody, false);
    const deniedJobs = await fetch(url + "/api/jobs", { headers: viewer });
    assert.equal(deniedJobs.status, 403);
    assert.equal((await deniedJobs.json()).error, "permission_denied");
    const deniedPlan = await fetch(url + "/api/plan", { method: "POST", headers: { ...viewer, "content-type": "application/json" }, body: JSON.stringify(basePlan) });
    assert.equal(deniedPlan.status, 403);
    const auditor = headers("auditor-1", "auditor");
    assert.equal((await fetch(url + "/api/health", { headers: auditor })).status, 200);
    assert.equal((await fetch(url + "/api/jobs", { headers: auditor })).status, 403);
  });
});

test("RC-34 operator may submit plans, but no execution is enabled and retries are idempotent", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const operator = headers("operator-1", "operator");
    const health = await fetch(url + "/api/health", { headers: operator });
    assert.equal(health.status, 200);
    assert.equal((await health.json()).executionEnabled, false);
    const first = await fetch(url + "/api/plan", { method: "POST", headers: { ...operator, "content-type": "application/json" }, body: JSON.stringify(basePlan) });
    assert.equal(first.status, 202);
    const firstBody = await first.json();
    assert.match(firstBody.job.actorRef, /^[a-f0-9]{64}$/);
    assert.equal(firstBody.job.actorRef, createHmac("sha256", actorSecret).update("rivercloud-actor-v1\0").update("https://issuer.example.test").update("\0").update("operator-1").digest("hex"));
    assert.deepEqual(firstBody.job.actorRoles, ["operator"]);
    assert.doesNotMatch(JSON.stringify(firstBody.job), /operator-1/);
    const duplicate = await fetch(url + "/api/plan", { method: "POST", headers: { ...operator, "content-type": "application/json" }, body: JSON.stringify(basePlan) });
    assert.equal(duplicate.status, 200);
    const duplicateBody = await duplicate.json();
    assert.equal(duplicateBody.duplicate, true);
    assert.equal(duplicateBody.job.id, firstBody.job.id);
    assert.equal("actorRef" in duplicateBody.job, false);
    assert.equal("actorRoles" in duplicateBody.job, false);
    assert.equal("plan" in duplicateBody.job, false);
    assert.equal(duplicateBody.job.state, "accepted_not_executed");
    const otherActor = await fetch(url + "/api/plan", { method: "POST", headers: { ...headers("operator-2", "operator"), "content-type": "application/json" }, body: JSON.stringify(basePlan) });
    assert.equal(otherActor.status, 200);
    const otherActorBody = await otherActor.json();
    assert.equal(otherActorBody.duplicate, true);
    assert.equal(otherActorBody.job.id, firstBody.job.id);
    assert.equal("actorRef" in otherActorBody.job, false);
    assert.equal("actorRoles" in otherActorBody.job, false);
    const jobs = await fetch(url + "/api/jobs", { headers: operator });
    assert.equal((await jobs.json()).jobs.length, 1);
  });
});

test("RC-37 admin may read the job queue", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const admin = headers("admin-1", "admin");
    const response = await fetch(url + "/api/jobs", { headers: admin });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).jobs, []);
  });
});

test("RC-34 rejects duplicate JSON object keys before planning", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const operator = headers("operator-1", "operator");
    const raw = '{"projectId":"riverspend","branch":"main","branch":"main","target":"staging","commit":"' + "b".repeat(40) + '"}';
    const response = await fetch(url + "/api/plan", { method: "POST", headers: { ...operator, "content-type": "application/json" }, body: raw });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, "invalid_json");
    const jobs = await fetch(url + "/api/jobs", { headers: operator });
    assert.deepEqual((await jobs.json()).jobs, []);
  });
});

test("RC-34 missing identity fails and unmapped groups are denied", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    assert.equal((await fetch(url + "/api/jobs")).status, 401);
    const noGroups = await fetch(url + "/api/jobs", { headers: { "x-forwarded-user": "user-1" } });
    assert.equal(noGroups.status, 401);
    const unknown = await fetch(url + "/api/jobs", { headers: headers("user-2", "unmapped-group") });
    assert.equal(unknown.status, 403);
    assert.equal((await unknown.json()).error, "role_not_mapped");
  });
});

test("RC-34 rejects wrong methods, media types and oversized bodies", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const operator = headers("operator-1", "operator");
    const wrongMethod = await fetch(url + "/api/plan", { headers: operator });
    assert.equal(wrongMethod.status, 405);
    const badType = await fetch(url + "/api/plan", { method: "POST", headers: { ...operator, "content-type": "application/jsonp" }, body: JSON.stringify(basePlan) });
    assert.equal(badType.status, 415);
    const oversized = await fetch(url + "/api/plan", { method: "POST", headers: { ...operator, "content-type": "application/json" }, body: JSON.stringify({ padding: "x".repeat(9000) }) });
    assert.equal(oversized.status, 413);
  });
});


test("RC-54 standalone API default rejects a local caller outside the private proxy peer", async () => {
  await withServer({}, async url => {
    const response = await fetch(url + "/api/health", { headers: headers("spoofed", "operator") });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, "untrusted_proxy");
  });
});


test("RC-137 rejects missing, short and placeholder actor pseudonym secrets",()=>{assert.throws(()=>createProxyApiServer({actorIssuer:"https://issuer.example.test",actorPseudonymSecret:"short"}),/actor_pseudonym_secret_required/);assert.throws(()=>createProxyApiServer({actorIssuer:"https://issuer.example.test",actorPseudonymSecret:"CHANGE_ME_generate_32_bytes_base64"}),/actor_pseudonym_secret_required/);});


test("RC-147 API identity comes only from the bearer token, not spoofed or duplicate forwarded headers", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const port = new URL(url).port;
    const token = makeTestToken("operator-1", "operator");
    const requests = [
      "GET /api/health HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer " + token + "\r\nX-Forwarded-User: operator-1\r\nX-Forwarded-User: attacker\r\nX-Forwarded-Groups: admin\r\nConnection: close\r\n\r\n",
      "GET /api/health HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer " + token + "\r\nX-Forwarded-User: attacker\r\nX-Forwarded-Groups: RiverCloudOperators\r\nX-Forwarded-Groups: RiverCloudAdmins\r\nConnection: close\r\n\r\n",
      "GET /api/health HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer " + token + "\r\nX-Forwarded-User: attacker,operator-1\r\nX-Forwarded-Groups: RiverCloudAdmins\r\nConnection: close\r\n\r\n"
    ];
    for (const request of requests) assert.match((await rawRequest(port, request)).split("\r\n")[0], / 200 /);
    const jobs = await fetch(url + "/api/jobs", { headers: headers("operator-1", "operator") });
    assert.deepEqual((await jobs.json()).jobs, []);
  });
});


test("RC-153 malformed forwarded group headers cannot override verified token groups", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const port = new URL(url).port;
    const token = makeTestToken("operator-1", "operator");
    for (const groups of ["operator,,admin", ",operator", "operator,"]) {
      const request = "GET /api/health HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer " + token +
        "\r\nX-Forwarded-User: attacker\r\nX-Forwarded-Groups: " + groups + "\r\nConnection: close\r\n\r\n";
      assert.match((await rawRequest(port, request)).split("\r\n")[0], / 200 /);
    }
    const jobs = await fetch(url + "/api/jobs", { headers: headers("operator-1", "operator") });
    assert.deepEqual((await jobs.json()).jobs, []);
  });
});

test("RC-151 admin actor revocation persists across API restart and can be lifted", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc151-revoke-"));
  const storeFile = path.join(root, "state.json");
  const targetRef = createHmac("sha256", actorSecret).update("rivercloud-actor-v1\0").update("https://issuer.example.test").update("\0").update("operator-2").digest("hex");
  const adminHeaders = headers("admin-1", "admin"), targetHeaders = headers("operator-2", "operator");
  const openServer = async () => {
    const server = createProxyApiServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap, actorPseudonymSecret: actorSecret, actorIssuer: testIssuer, oidcAudience: testAudience, groupsClaim: "groups", verifyIdentityToken: verifyTestIdentityToken, storeFile });
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    return { server, url: "http://127.0.0.1:" + server.address().port };
  };
  const closeServer = async server => { server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); };
  try {
    let current = await openServer();
    try {
      assert.equal((await fetch(current.url + "/api/health", { headers: targetHeaders })).status, 200);
      const denied = await fetch(current.url + "/api/actors/revoke", { method: "POST", headers: { ...targetHeaders, "content-type": "application/json" }, body: JSON.stringify({ actorRef: targetRef }) });
      assert.equal(denied.status, 403);
      const revoked = await fetch(current.url + "/api/actors/revoke", { method: "POST", headers: { ...adminHeaders, "content-type": "application/json" }, body: JSON.stringify({ actorRef: targetRef, reason: "test-only revocation" }) });
      assert.equal(revoked.status, 202);
      assert.equal((await revoked.json()).duplicate, false);
      const list = await fetch(current.url + "/api/actors/revocations", { headers: adminHeaders });
      assert.equal(list.status, 200);
      assert.equal((await list.json()).revocations[0].actorRef, targetRef);
      const blocked = await fetch(current.url + "/api/health", { headers: targetHeaders });
      assert.equal(blocked.status, 403);
      assert.equal((await blocked.json()).error, "actor_revoked");
    } finally { await closeServer(current.server); }

    current = await openServer();
    try {
      const blockedAfterRestart = await fetch(current.url + "/api/jobs", { headers: targetHeaders });
      assert.equal(blockedAfterRestart.status, 403);
      const restored = await fetch(current.url + "/api/actors/unrevoke", { method: "POST", headers: { ...adminHeaders, "content-type": "application/json" }, body: JSON.stringify({ actorRef: targetRef }) });
      assert.equal(restored.status, 200);
      assert.equal((await restored.json()).removed, true);
      assert.equal((await fetch(current.url + "/api/health", { headers: targetHeaders })).status, 200);
      assert.deepEqual((await (await fetch(current.url + "/api/actors/revocations", { headers: adminHeaders })).json()).revocations, []);
    } finally { await closeServer(current.server); }
  } finally { await rm(root, { recursive: true, force: true }); }
});



test("RC-152 rejects duplicate media type and ambiguous request framing before queueing", async () => {
  await withServer({ trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
    const port = new URL(url).port;
    const body = JSON.stringify(basePlan);
    const length = Buffer.byteLength(body);
    const prefix = "POST /api/plan HTTP/1.1\\r\\nHost: localhost\\r\\nAuthorization: Bearer " + makeTestToken("operator-1", "operator") + "\\r\\nX-Forwarded-User: operator-1\\r\\nX-Forwarded-Groups: operator\\r\\n";
    const duplicateContentType = prefix + "Content-Type: application/json\r\nContent-Type: text/plain\r\nContent-Length: " + length + "\r\nConnection: close\r\n\r\n" + body;
    const duplicateContentLength = prefix + "Content-Type: application/json\r\nContent-Length: " + length + "\r\nContent-Length: " + length + "\r\nConnection: close\r\n\r\n" + body;
    const contentLengthAndTransferEncoding = prefix + "Content-Type: application/json\r\nContent-Length: " + length + "\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n" + length.toString(16) + "\r\n" + body + "\r\n0\r\n\r\n";
    // Node's HTTP parser may close the socket without a response for malformed header framing.
    // Either an explicit 400 or a clean connection close is a rejection; no request may queue.
    for (const [label, request] of [
      ["duplicate Content-Type", duplicateContentType],
      ["duplicate Content-Length", duplicateContentLength],
      ["Content-Length plus Transfer-Encoding", contentLengthAndTransferEncoding]
    ]) {
      const response = await rawRequest(port, request);
      assert.ok(response === "" || / 400 /.test(response.split("\r\n")[0]), label + " must be rejected");
    }
    const jobs = await fetch(url + "/api/jobs", { headers: headers("operator-1", "operator") });
    assert.deepEqual((await jobs.json()).jobs, []);
  });
});


test("RC-158 actor pseudonyms are scoped to a validated HTTPS issuer", async () => {
  assert.throws(() => createProxyApiServer({ actorIssuer: "http://issuer.example.test", actorPseudonymSecret: actorSecret }), /actor_issuer_invalid/);
  assert.throws(() => createProxyApiServer({ actorIssuer: "https://issuer.example.test?query", actorPseudonymSecret: actorSecret }), /actor_issuer_invalid/);
  assert.throws(() => createProxyApiServer({ actorIssuer: "", actorPseudonymSecret: actorSecret }), /actor_issuer_invalid/);
  async function submitForIssuer(actorIssuer, commit) {
    let ref;
    await withServer({ actorIssuer, trustedProxyAddress: "127.0.0.1", groupRoleMap }, async url => {
      const response = await fetch(url + "/api/plan", { method: "POST", headers: { ...headers("same-subject", "operator", actorIssuer), "content-type": "application/json" }, body: JSON.stringify({ ...basePlan, commit }) });
      assert.equal(response.status, 202);
      ref = (await response.json()).job.actorRef;
    });
    return ref;
  }
  const issuerA = "https://issuer-a.example.test";
  const issuerB = "https://issuer-b.example.test";
  const refA = await submitForIssuer(issuerA, "c".repeat(40));
  const refB = await submitForIssuer(issuerB, "d".repeat(40));
  assert.match(refA, /^[a-f0-9]{64}$/);
  assert.match(refB, /^[a-f0-9]{64}$/);
  assert.notEqual(refA, refB, "same subject under different issuers must not share revocation identity");
});


test("RC-160 API rejects group-role accessors without evaluating them",()=>{
 let getterCalls=0;
 const hostile={};
 Object.defineProperty(hostile,"operator",{enumerable:true,get(){getterCalls++;return "operator";}});
 assert.throws(()=>createProxyApiServer({actorPseudonymSecret:actorSecret,actorIssuer:"https://issuer.example.test",groupRoleMap:hostile}),/invalid_group_role_map/);
 assert.equal(getterCalls,0);
});


const oidcTestIssuer = "https://issuer.example.test";
const oidcTestAudience = "rivercloud-jwt-tests";
const oidcTestNow = Date.now();
const oidcTestSeconds = Math.floor(oidcTestNow / 1000);
const oidcTestKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const oidcTestJwk = { ...oidcTestKeys.publicKey.export({ format: "jwk" }), kid: "rivercloud-test-kid", use: "sig", alg: "RS256" };
const oidcTestJwks = { keys: [oidcTestJwk] };
function makeSignedOidcToken(claimOverrides = {}, headerOverrides = {}) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: oidcTestJwk.kid, typ: "JWT", ...headerOverrides })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iss: oidcTestIssuer, sub: "operator-1", aud: oidcTestAudience, iat: oidcTestSeconds,
    exp: oidcTestSeconds + 300, groups: ["RiverCloudOperators"], ...claimOverrides
  })).toString("base64url");
  const input = header + "." + payload;
  return input + "." + sign("RSA-SHA256", Buffer.from(input), oidcTestKeys.privateKey).toString("base64url");
}
function oidcMockFetch(metadataOverrides = {}, jwks = oidcTestJwks) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (options.redirect !== "error") throw new Error("redirects must be disabled");
    if (url === oidcTestIssuer + "/.well-known/openid-configuration") return new Response(JSON.stringify({
      issuer: oidcTestIssuer, jwks_uri: oidcTestIssuer + "/jwks", ...metadataOverrides
    }), { status: 200 });
    if (url === oidcTestIssuer + "/jwks") return new Response(JSON.stringify(jwks), { status: 200 });
    throw new Error("unexpected OIDC URL");
  };
  return { calls, fetchImpl };
}

test("RC-164 RS256 verifier validates signature, issuer, audience, subject and temporal claims", () => {
  const claims = verifyOidcIdToken(makeSignedOidcToken(), {
    issuer: oidcTestIssuer, audience: oidcTestAudience, jwks: oidcTestJwks, now: oidcTestNow
  });
  assert.equal(claims.sub, "operator-1");
  assert.deepEqual(claims.groups, ["RiverCloudOperators"]);
});

test("RC-164 rejects tampered signatures, wrong issuer/audience, expiry and future issue time", () => {
  const token = makeSignedOidcToken();
  const parts = token.split(".");
  const tampered = parts[0] + "." + parts[1] + "." + (parts[2][0] === "A" ? "B" : "A") + parts[2].slice(1);
  const options = { issuer: oidcTestIssuer, audience: oidcTestAudience, jwks: oidcTestJwks, now: oidcTestNow };
  assert.throws(() => verifyOidcIdToken(tampered, options), /oidc_signature_invalid/);
  assert.throws(() => verifyOidcIdToken(makeSignedOidcToken({ iss: "https://other.example.test" }), options), /oidc_subject_or_issuer_invalid/);
  assert.throws(() => verifyOidcIdToken(makeSignedOidcToken({ aud: "other-client" }), options), /oidc_audience_mismatch/);
  assert.throws(() => verifyOidcIdToken(makeSignedOidcToken({ exp: oidcTestSeconds - 60 }), options), /oidc_time_window_invalid/);
  assert.throws(() => verifyOidcIdToken(makeSignedOidcToken({ iat: oidcTestSeconds + 600 }), options), /oidc_time_window_invalid/);
});

test("RC-164 rejects unsigned, alternate-algorithm, key-URL and duplicate-claim JWTs", () => {
  const options = { issuer: oidcTestIssuer, audience: oidcTestAudience, jwks: oidcTestJwks, now: oidcTestNow };
  assert.throws(() => verifyOidcIdToken(makeSignedOidcToken({}, { alg: "none" }), options), /oidc_algorithm_unsupported/);
  assert.throws(() => verifyOidcIdToken(makeSignedOidcToken({}, { jku: oidcTestIssuer + "/attacker-jwks" }), options), /oidc_header_invalid/);
  assert.throws(() => verifyOidcIdToken(makeSignedOidcToken({}, { kid: "unknown-kid" }), options), /oidc_signing_key_unknown/);
  const h = Buffer.from('{"alg":"RS256","kid":"rivercloud-test-kid","typ":"JWT"}').toString("base64url");
  const p = Buffer.from('{"iss":"one","iss":"two"}').toString("base64url");
  assert.throws(() => verifyOidcIdToken(h + "." + p + ".AA", options), /oidc_claims_invalid/);
  assert.throws(() => verifyOidcIdToken("x".repeat(16385), options), /oidc_token_size_invalid/);
});

test("RC-164 JWKS resolver caches same-origin discovery and rejects issuer or JWKS-origin mismatch", async () => {
  const mock = oidcMockFetch();
  const verify = createOidcTokenVerifier({ issuer: oidcTestIssuer, audience: oidcTestAudience, fetchImpl: mock.fetchImpl, now: () => oidcTestNow });
  assert.equal((await verify(makeSignedOidcToken())).sub, "operator-1");
  assert.equal((await verify(makeSignedOidcToken({ sub: "operator-2" }))).sub, "operator-2");
  assert.equal(mock.calls.length, 2);
  assert.equal(mock.calls[0].options.redirect, "error");

  const wrongIssuer = oidcMockFetch({ issuer: "https://attacker.example.test" });
  const verifyWrong = createOidcTokenVerifier({ issuer: oidcTestIssuer, audience: oidcTestAudience, fetchImpl: wrongIssuer.fetchImpl, now: () => oidcTestNow });
  await assert.rejects(verifyWrong(makeSignedOidcToken()), /oidc_discovery_mismatch/);
  const crossOrigin = oidcMockFetch({ jwks_uri: "https://attacker.example.test/jwks" });
  const verifyCrossOrigin = createOidcTokenVerifier({ issuer: oidcTestIssuer, audience: oidcTestAudience, fetchImpl: crossOrigin.fetchImpl, now: () => oidcTestNow });
  await assert.rejects(verifyCrossOrigin(makeSignedOidcToken()), /oidc_jwks_uri_invalid/);
});

test("RC-164 API routes bind role and actor attribution to the verified ID token, not forwarded headers", async () => {
  const issuer = oidcTestIssuer, audience = "rivercloud-api-client";
  const fetchImpl = oidcMockFetch();
  const verifyIdentityToken = createOidcTokenVerifier({ issuer, audience: oidcTestAudience, fetchImpl: fetchImpl.fetchImpl, now: () => oidcTestNow });
  const token = makeSignedOidcToken({ aud: oidcTestAudience });
  const root = await mkdtemp(path.join(os.tmpdir(), "rc164-real-jwt-route-"));
  const server = createProxyApiServer({
    trustedProxyAddress: "127.0.0.1",
    groupRoleMap: { RiverCloudOperators: "operator", RiverCloudAdmins: "admin" },
    actorPseudonymSecret: actorSecret,
    actorIssuer: issuer,
    oidcAudience: oidcTestAudience,
    groupsClaim: "groups",
    verifyIdentityToken,
    storeFile: path.join(root, "state.json")
  });
  try {
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    const url = "http://127.0.0.1:" + server.address().port;
    const requestHeaders = { authorization: "Bearer " + token, "x-forwarded-user": "attacker-admin", "x-forwarded-groups": "RiverCloudAdmins" };
    assert.equal((await fetch(url + "/api/health", { headers: requestHeaders })).status, 200);
    assert.equal((await fetch(url + "/api/actors/revocations", { headers: requestHeaders })).status, 403);
    const plan = await fetch(url + "/api/plan", {
      method: "POST", headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify({ ...basePlan, commit: "e".repeat(40) })
    });
    assert.equal(plan.status, 202);
    const job = (await plan.json()).job;
    assert.deepEqual(job.actorRoles, ["operator"]);
    assert.equal(job.actorRef, createHmac("sha256", actorSecret).update("rivercloud-actor-v1\\0").update(issuer).update("\\0").update("operator-1").digest("hex"));
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
