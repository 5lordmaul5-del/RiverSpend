import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('RiverLive health endpoint is explicit that media is not configured', async () => {
  const server = await read('../src/server.mjs');
  assert.match(server, /GET.*healthz/);
  assert.match(server, /control-plane-scaffold/);
  assert.match(server, /mediaEngine: 'not-configured'/);
});

test('RiverLive container binds its port to localhost by default', async () => {
  const compose = await read('../docker-compose.yml');
  assert.match(compose, /127\.0\.0\.1:8787:8787/);
  assert.match(compose, /no-new-privileges:true/);
  assert.match(compose, /cap_drop:[\s\S]*- ALL/);
});

test('RiverLive documentation forbids production cutover before media tests', async () => {
  const docs = await read('../README.md');
  assert.match(docs, /does \*\*not\*\* yet relay audio\/video/);
  assert.match(docs, /two-user and multi-user device tests pass/);
  assert.match(docs, /LiveKit fallback/);
});
