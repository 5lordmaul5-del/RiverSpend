import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const compose = await readFile(new URL("../infra/rivercloud/compose.yaml", import.meta.url), "utf8");
const ignore = await readFile(new URL("../infra/rivercloud/.gitignore", import.meta.url), "utf8");
const env = await readFile(new URL("../infra/rivercloud/.env.example", import.meta.url), "utf8");

test("RiverCloud local services publish only on loopback", () => {
  assert.match(compose, /127\.0\.0\.1:5433:5432/);
  assert.match(compose, /127\.0\.0\.1:3001:3000/);
  assert.match(compose, /127\.0\.0\.1:2222:22/);
  assert.match(compose, /127\.0\.0\.1:9000:9000/);
  assert.match(compose, /127\.0\.0\.1:9001:9001/);
  assert.doesNotMatch(compose, /- ["'](?:5432|3000|22|9000|9001):/);
});

test("RiverCloud persists database, Forgejo and object storage in named volumes", () => {
  for (const volume of ["riverdb_data", "rivergit_data", "rivercloud_data"]) {
    assert.match(compose, new RegExp(volume + ":"));
  }
  assert.match(compose, /condition: service_healthy/);
});

test("RiverCloud local secrets and backups are excluded from Git", () => {
  assert.match(ignore, /^\.env$/m);
  assert.match(ignore, /backups\//);
  assert.match(env, /RIVERDB_PASSWORD=CHANGE_ME/);
  assert.match(env, /RIVERCLOUD_ROOT_PASSWORD=CHANGE_ME/);
});
