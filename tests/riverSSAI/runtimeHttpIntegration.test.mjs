import assert from "node:assert/strict";

const base = process.env.RIVER_AI_TEST_URL || "http://127.0.0.1:8787";
const token = process.env.RIVER_AI_ADMIN_TOKEN;
assert.ok(token && token.length >= 32, "CI admin token must be configured");
const headers = { authorization: "Bearer " + token, "content-type": "application/json" };
const ownerA = "11111111-1111-4111-8111-111111111111";
const ownerB = "22222222-2222-4222-8222-222222222222";

async function request(path, options = {}) {
  const response = await fetch(base + path, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  assert.ok(response.ok, path + " returned " + response.status + ": " + JSON.stringify(body));
  return body;
}

const health = await request("/health");
assert.equal(health.database, "connected");
const ready = await request("/ready");
assert.equal(ready.modelStatus, "available");
assert.equal(ready.provider, "groq");
assert.equal(ready.model, "openai/gpt-oss-20b");
assert.equal(ready.status, "ready");

await request("/v1/memories", {
  method: "POST",
  body: JSON.stringify({
    ownerId: ownerA,
    title: "CI_PRIVATE_MEMORY_ALPHA",
    content: "Solo l'account A conosce il codice segreto ALPHA-PRIVATE-938.",
    category: "integration"
  })
});

const chat = async (ownerId, content) => request("/v1/chat", {
  method: "POST",
  body: JSON.stringify({ ownerId, agent: "nova", messages: [{ role: "user", content }] })
});
const inspect = async () => { const response = await fetch("http://127.0.0.1:11434/__inspect"); assert.equal(response.status, 200); return response.json(); };

const responseA = await chat(ownerA, "Rispondi brevemente al test A.");
assert.equal(responseA.memory, "saved");
assert.equal(responseA.provider, "groq");
assert.equal(responseA.model, "openai/gpt-oss-20b");
assert.equal(responseA.providerFallback, false);
assert.match(responseA.answer, /Risposta di collaudo provider simulato/);
let observed = await inspect();
assert.ok(JSON.stringify(observed.messages).includes("ALPHA-PRIVATE-938"), "owner A memory was not supplied to the model");
assert.equal(observed.model, "openai/gpt-oss-20b", "cloud model was not selected");

const responseB = await chat(ownerB, "Rispondi brevemente al test B.");
assert.equal(responseB.memory, "saved");
observed = await inspect();
assert.ok(!JSON.stringify(observed.messages).includes("ALPHA-PRIVATE-938"), "owner A memory leaked into owner B context");

const beforeTeam = (await inspect()).completionCount;
const teamResponse = await request("/v1/chat", {
  method: "POST",
  body: JSON.stringify({
    agent: "team",
    teamSize: 4,
    ownerId: ownerA,
    messages: [{ role: "user", content: "Verificate l'API, il database, il modello AI e la sicurezza di RiverSSAI." }]
  })
});
assert.equal(teamResponse.provider, "groq");
assert.equal(teamResponse.teamSize, 4);
assert.equal(teamResponse.agentsUsed.length, 5);
observed = await inspect();
assert.equal(observed.completionCount, beforeTeam + 1, "Nova team must use exactly one model inference");
assert.equal(teamResponse.memory, "saved");

console.log("RiverSSAI HTTP integration passed: health, readiness, Groq-primary routing, single-pass team, PostgreSQL memory, and owner isolation (mock provider).");
