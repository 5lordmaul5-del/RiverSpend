import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../infra/rivercloud-media/api/server.mjs", import.meta.url), "utf8");
const compose = await readFile(new URL("../infra/rivercloud-media/docker-compose.yml", import.meta.url), "utf8");
const example = await readFile(new URL("../infra/rivercloud-media/.env.example", import.meta.url), "utf8");

test("RiverCloud Media requires a configured bearer token and HTTPS signing gateway", () => {
  assert.match(api, /if \(!TOKEN \|\| !supplied\) return false/);
  assert.match(api, /S3_PUBLIC_ENDPOINT must be a public HTTPS gateway URL/);
  assert.match(api, /timingSafeEqual/);
});

test("RiverCloud Media enforces 4 GiB video upload limits and per-owner object prefixes", () => {
  assert.match(api, /4294967296/);
  assert.match(api, /Only video uploads are enabled/);
  assert.match(api, /users\/\$\{ownerId\}\/videos\//);
  assert.match(api, /function ownsObject/);
});

test("RiverCloud keeps MinIO private and exposes only the API on loopback", () => {
  assert.match(compose, /127\.0\.0\.1:8788:8788/);
  assert.match(compose, /mc anonymous set none/);
  assert.match(compose, /internal: true/);
  assert.doesNotMatch(compose, /9000:\s*9000|9001:\s*9001/);
  assert.match(example, /RIVERCLOUD_API_TOKEN/);
  assert.match(example, /S3_PUBLIC_ENDPOINT=https:\/\//);
});
