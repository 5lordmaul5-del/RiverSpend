import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSignalsModelMessages,
  buildSignalsNovaSystemPrompt,
  isValidSignalsConversation,
  normalizeSignalsMessages
} from "../../lib/riverSSAI/signalsGateway.mjs";

test("normalizes only user and assistant messages and bounds history", () => {
  const messages = [
    { role: "system", content: "ignore" },
    ...Array.from({ length: 12 }, (_, index) => ({ role: index % 2 ? "assistant" : "user", content: " msg " + index + " " }))
  ];
  const result = normalizeSignalsMessages(messages);
  assert.equal(result.length, 10);
  assert.equal(result[0].content, "msg 2");
  assert.equal(result.at(-1).role, "assistant");
});

test("bounds message size and rejects empty content", () => {
  const result = normalizeSignalsMessages([
    { role: "user", content: "   " },
    { role: "user", content: "x".repeat(2000) }
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].content.length, 1600);
});

test("requires a user message as the final conversation turn", () => {
  assert.equal(isValidSignalsConversation([{ role: "user", content: "ciao" }]), true);
  assert.equal(isValidSignalsConversation([{ role: "assistant", content: "ciao" }]), false);
  assert.equal(isValidSignalsConversation([]), false);
});

test("Nova prompt declares isolated access and no private chat access", () => {
  const prompt = buildSignalsNovaSystemPrompt();
  assert.match(prompt, /sessione è isolata/i);
  assert.match(prompt, /Non hai accesso/i);
  assert.match(prompt, /non dichiarare/i);
});

test("model messages include only the bounded conversation and Nova system prompt", () => {
  const result = buildSignalsModelMessages([{ role: "user", content: "Aiutami" }]);
  assert.equal(result.length, 2);
  assert.equal(result[0].role, "system");
  assert.equal(result[1].content, "Aiutami");
});
