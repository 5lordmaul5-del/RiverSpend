import test from "node:test";
import assert from "node:assert/strict";
import { createApiKey, verifyApiKey, getApiKeyPrefix } from "../server/rivercloud-api-keys.mjs";

test("creates unique opaque API keys and stores only a digest", () => {
  const a = createApiKey();
  const b = createApiKey();
  assert.match(a.token, /^rsc_live_[a-f0-9]{12}_[A-Za-z0-9_-]{43}$/);
  assert.equal(a.keyPrefix, getApiKeyPrefix(a.token));
  assert.equal(a.keyHash.length, 64);
  assert.notEqual(a.token, a.keyHash);
  assert.notEqual(a.token, b.token);
  assert.notEqual(a.keyHash, b.keyHash);
});

test("verifies the correct key and rejects tampering or malformed input", () => {
  const key = createApiKey();
  assert.equal(verifyApiKey(key.token, key.keyHash), true);
  assert.equal(verifyApiKey(`${key.token}x`, key.keyHash), false);
  assert.equal(verifyApiKey("not-a-key", key.keyHash), false);
  assert.equal(verifyApiKey(key.token, "bad-hash"), false);
  assert.equal(verifyApiKey(null, key.keyHash), false);
  assert.equal(verifyApiKey(key.token, null), false);
});

test("prefix is only a lookup hint and never verifies authorization", () => {
  const key = createApiKey();
  assert.equal(getApiKeyPrefix(key.token), key.keyPrefix);
  assert.equal(getApiKeyPrefix("invalid"), null);
});
