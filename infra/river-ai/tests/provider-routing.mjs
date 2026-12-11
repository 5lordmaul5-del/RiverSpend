import assert from "node:assert/strict";

process.env.RIVER_AI_PROVIDER_ORDER = "gemini,groq,ollama";
process.env.GEMINI_API_KEY = "test-gemini-key";
process.env.GROQ_API_KEY = "test-groq-key";
process.env.RIVER_AI_LOCAL_URL = "http://ollama.test/v1/chat/completions";
process.env.RIVER_AI_LOCAL_MODEL = "test-ollama-model";
process.env.RIVER_AI_GEMINI_MODEL = "test-gemini-model";
process.env.RIVER_AI_GROQ_MODEL = "test-groq-model";

const { callRoutedModel } = await import("../../../server/river-ai-provider.mjs");
const jsonResponse = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});
const openAiResponse = (answer) => jsonResponse(200, {
  choices: [{ message: { content: answer } }]
});

let mode = "gemini-fails-groq-succeeds";
globalThis.fetch = async (url) => {
  const target = String(url);
  if (mode === "gemini-fails-groq-succeeds") {
    if (target.includes("generativelanguage.googleapis.com")) return jsonResponse(503, {});
    if (target.includes("api.groq.com")) return openAiResponse("risposta-groq");
    if (target.includes("ollama.test")) return openAiResponse("risposta-ollama");
  }
  if (mode === "gemini-groq-fail-ollama-succeeds") {
    if (target.includes("generativelanguage.googleapis.com")) return jsonResponse(503, {});
    if (target.includes("api.groq.com")) return jsonResponse(502, {});
    if (target.includes("ollama.test")) return openAiResponse("risposta-ollama-fallback");
  }
  if (mode === "gemini-succeeds") {
    if (target.includes("generativelanguage.googleapis.com")) {
      return jsonResponse(200, { candidates: [{ content: { parts: [{ text: "risposta-gemini" }] } }] });
    }
    throw new Error("Un provider successivo non doveva essere chiamato");
  }
  if (mode === "ollama-only") {
    if (target.includes("ollama.test")) return openAiResponse("risposta-solo-ollama");
    throw new Error("Un provider non configurato non doveva essere chiamato");
  }
  if (mode === "all-fail") return jsonResponse(503, {});
  if (mode === "long-error") throw new Error("x".repeat(240));
  if (mode === "groq-primary") {
    if (target.includes("api.groq.com")) return openAiResponse("risposta-groq-primaria");
    throw new Error("Il provider fuori ordine non doveva essere chiamato: " + target);
  }
  throw new Error("Richiesta inattesa al provider: " + target);
};

const fallback = await callRoutedModel([{ role: "user", content: "test" }]);
assert.equal(fallback.answer, "risposta-groq");
assert.equal(fallback.provider, "groq");
assert.equal(fallback.model, "test-groq-model");
assert.equal(fallback.fallback, true);
assert.equal(fallback.failures.length, 1);
assert.equal(fallback.failures[0].provider, "gemini");

mode = "gemini-groq-fail-ollama-succeeds";
const localFallback = await callRoutedModel([{ role: "user", content: "test" }]);
assert.equal(localFallback.answer, "risposta-ollama-fallback");
assert.equal(localFallback.provider, "ollama");
assert.equal(localFallback.model, "test-ollama-model");
assert.equal(localFallback.fallback, true);
assert.deepEqual(localFallback.failures.map((item) => item.provider), ["gemini", "groq"]);

mode = "gemini-succeeds";
const primary = await callRoutedModel([{ role: "user", content: "test" }]);
assert.equal(primary.provider, "gemini");
assert.equal(primary.model, "test-gemini-model");
assert.equal(primary.fallback, false);
assert.deepEqual(primary.failures, []);

mode = "ollama-only";
delete process.env.GEMINI_API_KEY;
delete process.env.GROQ_API_KEY;
const unconfiguredSkipped = await callRoutedModel([{ role: "user", content: "test" }]);
assert.equal(unconfiguredSkipped.answer, "risposta-solo-ollama");
assert.equal(unconfiguredSkipped.provider, "ollama");
assert.equal(unconfiguredSkipped.model, "test-ollama-model");
assert.equal(unconfiguredSkipped.fallback, false);
assert.deepEqual(unconfiguredSkipped.failures, []);
process.env.GEMINI_API_KEY = "test-gemini-key";
process.env.GROQ_API_KEY = "test-groq-key";

mode = "all-fail";
await assert.rejects(
  () => callRoutedModel([{ role: "user", content: "test" }]),
  (error) => {
    assert.equal(error.failures.length, 3);
    assert.deepEqual(error.failures.map((item) => item.provider), ["gemini", "groq", "ollama"]);
    return true;
  }
);

mode = "long-error";
await assert.rejects(
  () => callRoutedModel([{ role: "user", content: "test" }]),
  (error) => {
    assert.deepEqual(error.failures.map((item) => item.provider), ["gemini", "groq", "ollama"]);
    for (const failure of error.failures) {
      assert.equal(typeof failure.error, "string");
      assert.ok(failure.error.length <= 180, "failure details must stay bounded");
    }
    return true;
  }
);

process.env.RIVER_AI_PROVIDER_ORDER = "groq,gemini,ollama";
mode = "groq-primary";
const { callRoutedModel: callCustomOrderModel } = await import("../../../server/river-ai-provider.mjs?ru011-custom-order");
const customOrder = await callCustomOrderModel([{ role: "user", content: "test custom order" }]);
assert.equal(customOrder.answer, "risposta-groq-primaria");
assert.equal(customOrder.provider, "groq");
assert.equal(customOrder.model, "test-groq-model");
assert.equal(customOrder.fallback, false);
assert.deepEqual(customOrder.failures, []);

process.env.RIVER_AI_PROVIDER_ORDER = "gemini,gemini,groq,groq,ollama,ollama";
mode = "duplicate-order";
const duplicateCalls = { gemini: 0, groq: 0, ollama: 0 };
globalThis.fetch = async (url) => {
  const target = String(url);
  if (target.includes("generativelanguage.googleapis.com")) {
    duplicateCalls.gemini += 1;
    return jsonResponse(503, {});
  }
  if (target.includes("api.groq.com")) {
    duplicateCalls.groq += 1;
    return openAiResponse("risposta-groq-duplicati");
  }
  if (target.includes("ollama.test")) {
    duplicateCalls.ollama += 1;
    return openAiResponse("risposta-ollama-duplicati");
  }
  throw new Error("Provider inatteso: " + target);
};
const { callRoutedModel: callDeduplicatedOrderModel } = await import("../../../server/river-ai-provider.mjs?ru012-dedup");
const deduplicatedOrder = await callDeduplicatedOrderModel([{ role: "user", content: "test duplicate order" }]);
assert.equal(deduplicatedOrder.answer, "risposta-groq-duplicati");
assert.equal(deduplicatedOrder.provider, "groq");
assert.equal(deduplicatedOrder.model, "test-groq-model");
assert.equal(deduplicatedOrder.fallback, true);
assert.deepEqual(deduplicatedOrder.failures.map((item) => item.provider), ["gemini"]);
assert.deepEqual(duplicateCalls, { gemini: 1, groq: 1, ollama: 0 });

process.env.RIVER_AI_PROVIDER_ORDER = "unknown, , GEMINI-vNext, provider-x";
const invalidOrderCalls = { gemini: 0, groq: 0, ollama: 0 };
globalThis.fetch = async (url) => {
  const target = String(url);
  if (target.includes("generativelanguage.googleapis.com")) invalidOrderCalls.gemini += 1;
  else if (target.includes("api.groq.com")) invalidOrderCalls.groq += 1;
  else if (target.includes("ollama.test")) {
    invalidOrderCalls.ollama += 1;
    return openAiResponse("risposta-ordine-non-valido-ollama");
  }
  throw new Error("Un provider non previsto è stato chiamato: " + target);
};
const { callRoutedModel: callInvalidOrderModel } = await import("../../../server/river-ai-provider.mjs?ru013-invalid-order");
const invalidOrder = await callInvalidOrderModel([{ role: "user", content: "test invalid order" }]);
assert.equal(invalidOrder.answer, "risposta-ordine-non-valido-ollama");
assert.equal(invalidOrder.provider, "ollama");
assert.equal(invalidOrder.model, "test-ollama-model");
assert.equal(invalidOrder.fallback, false);
assert.deepEqual(invalidOrder.failures, []);
assert.deepEqual(invalidOrderCalls, { gemini: 0, groq: 0, ollama: 1 });

process.env.RIVER_AI_PROVIDER_ORDER = "";
mode = "gemini-succeeds";
const { callRoutedModel: callEmptyOrderModel } = await import("../../../server/river-ai-provider.mjs?ru014-empty-order");
const emptyOrder = await callEmptyOrderModel([{ role: "user", content: "test empty order" }]);
assert.equal(emptyOrder.answer, "risposta-gemini");
assert.equal(emptyOrder.provider, "gemini");
assert.equal(emptyOrder.model, "test-gemini-model");
assert.equal(emptyOrder.fallback, false);
assert.deepEqual(emptyOrder.failures, []);

process.env.RIVER_AI_PROVIDER_ORDER = "   ,   , ";
invalidOrderCalls.gemini = 0;
invalidOrderCalls.groq = 0;
invalidOrderCalls.ollama = 0;
const { callRoutedModel: callWhitespaceOrderModel } = await import("../../../server/river-ai-provider.mjs?ru015-whitespace-order");
const whitespaceOrder = await callWhitespaceOrderModel([{ role: "user", content: "test whitespace order" }]);
assert.equal(whitespaceOrder.answer, "risposta-ordine-non-valido-ollama");
assert.equal(whitespaceOrder.provider, "ollama");
assert.equal(whitespaceOrder.model, "test-ollama-model");
assert.equal(whitespaceOrder.fallback, false);
assert.deepEqual(whitespaceOrder.failures, []);
assert.deepEqual(invalidOrderCalls, { gemini: 0, groq: 0, ollama: 1 });

mode = "network-unreachable";
const networkFailureCalls = { gemini: 0, groq: 0, ollama: 0 };
globalThis.fetch = async (url) => {
  const target = String(url);
  if (target.includes("generativelanguage.googleapis.com")) {
    networkFailureCalls.gemini += 1;
    throw new Error("Gemini network unreachable");
  }
  if (target.includes("api.groq.com")) {
    networkFailureCalls.groq += 1;
    throw new Error("Groq connection refused");
  }
  if (target.includes("ollama.test")) {
    networkFailureCalls.ollama += 1;
    throw new Error("Ollama host unreachable");
  }
  throw new Error("Provider inatteso: " + target);
};
const { callRoutedModel: callNetworkFailureModel } = await import("../../../server/river-ai-provider.mjs?ru016-network-failure");
await assert.rejects(
  () => callNetworkFailureModel([{ role: "user", content: "test network failure" }]),
  (error) => {
    assert.deepEqual(error.failures.map((item) => item.provider), ["gemini", "groq", "ollama"]);
    assert.deepEqual(error.failures.map((item) => item.error), [
      "Gemini network unreachable",
      "Groq connection refused",
      "Ollama host unreachable"
    ]);
    return true;
  }
);
assert.deepEqual(networkFailureCalls, { gemini: 1, groq: 1, ollama: 1 });

console.log("Provider primary selection: PASS");
console.log("Gemini to Groq fallback + provider/model trace: PASS");
console.log("Gemini/Groq to Ollama fallback + provider/model trace: PASS");
console.log("Unconfigured providers skipped without false failures: PASS");
console.log("All-provider failure reporting: PASS");
console.log("Provider failure trace length guard: PASS");
console.log("Custom provider order (Groq primary): PASS");
console.log("Duplicate provider entries attempted only once: PASS");
console.log("Invalid provider order safely defaults to Ollama: PASS");
console.log("Empty provider order uses documented default priority: PASS");
console.log("Whitespace-only provider order safely uses Ollama: PASS");
console.log("Network failures trigger ordered provider fallback and diagnostics: PASS");


process.env.RIVER_AI_PROVIDER_ORDER = "gemini";
process.env.RIVER_AI_PROVIDER_TIMEOUT_MS = "10000";
mode = "timeout-signal";
let timeoutSignalObserved = false;
globalThis.fetch = async (url, options = {}) => {
  assert.ok(options.signal instanceof AbortSignal, "provider request must receive an AbortSignal");
  assert.equal(options.signal.aborted, false, "timeout signal must be active when request starts");
  timeoutSignalObserved = true;
  return jsonResponse(200, {
    candidates: [{ content: { parts: [{ text: "risposta-timeout-signal" }] } }]
  });
};
const { callRoutedModel: callTimeoutSignalModel } = await import("../../../server/river-ai-provider.mjs?ru017-timeout-signal");
const timeoutSignalResult = await callTimeoutSignalModel([{ role: "user", content: "test timeout signal" }]);
assert.equal(timeoutSignalResult.answer, "risposta-timeout-signal");
assert.equal(timeoutSignalResult.provider, "gemini");
assert.equal(timeoutSignalResult.fallback, false);
assert.equal(timeoutSignalObserved, true);

console.log("Provider request timeout AbortSignal is attached and active: PASS");


process.env.RIVER_AI_PROVIDER_ORDER = "gemini";
const timeoutBounds = [];
const originalTimeout = AbortSignal.timeout;
AbortSignal.timeout = (milliseconds) => {
  timeoutBounds.push(milliseconds);
  return new AbortController().signal;
};
globalThis.fetch = async () => jsonResponse(200, {
  candidates: [{ content: { parts: [{ text: "risposta-timeout-bound" }] } }]
});
process.env.RIVER_AI_PROVIDER_TIMEOUT_MS = "1";
const { callRoutedModel: callMinimumTimeoutModel } = await import("../../../server/river-ai-provider.mjs?ru018-min-timeout");
const minimumTimeout = await callMinimumTimeoutModel([{ role: "user", content: "test minimum timeout" }]);
assert.equal(minimumTimeout.answer, "risposta-timeout-bound");
assert.equal(timeoutBounds.at(-1), 10000, "timeout must be clamped to at least 10000ms");

process.env.RIVER_AI_PROVIDER_TIMEOUT_MS = "999999";
const { callRoutedModel: callMaximumTimeoutModel } = await import("../../../server/river-ai-provider.mjs?ru018-max-timeout");
const maximumTimeout = await callMaximumTimeoutModel([{ role: "user", content: "test maximum timeout" }]);
assert.equal(maximumTimeout.answer, "risposta-timeout-bound");
assert.equal(timeoutBounds.at(-1), 120000, "timeout must be clamped to at most 120000ms");
AbortSignal.timeout = originalTimeout;

console.log("Provider timeout minimum/maximum bounds are enforced: PASS");
