import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("standalone Nova scopes memory reads and writes to the authenticated owner id", async () => {
  const runtime = await readFile(new URL("../../server/river-ai-standalone.mjs", import.meta.url), "utf8");
  assert.match(runtime, /const ownerId = body\.ownerId === undefined \? "owner" : String\(body\.ownerId\)/);
  assert.match(runtime, /WHERE owner_id=\$1 ORDER BY created_at DESC LIMIT 8/);
  assert.match(runtime, /\[ownerId\]/);
  assert.match(runtime, /INSERT INTO river_ai_memories\(owner_id,title,content,category,source\)/);
  assert.match(runtime, /INSERT INTO river_ai_memories\(owner_id,title,content,category\) VALUES\(\$1,\$2,\$3,\$4\)/);
  assert.match(runtime, /\[ownerId, title, content, category\]/);
  assert.doesNotMatch(runtime, /WHERE owner_id='owner'/);
  assert.match(runtime, /\["\/health", "\/ready"\]\.includes\(url\.pathname\) && !authorized\(req\)/);
  const gateway = await readFile(new URL("../../pages/api/river-ai/chat.js", import.meta.url), "utf8");
  assert.match(gateway, /ownerId: user\.id/);
  assert.match(gateway, /verifyRiverSpendOwner\(authClient, accessToken\)/);
  assert.match(gateway, /Authorization: "Bearer " \+ runtimeToken/);
  const compose = await readFile(new URL("../../infra/river-ai/docker-compose.yml", import.meta.url), "utf8");
  assert.match(compose, /authorization:'Bearer '\+process\.env\.RIVER_AI_ADMIN_TOKEN/);
});
