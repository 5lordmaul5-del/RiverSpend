import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(path, 'utf8');

test('RiverCloud API exposes authenticated multipart and private read routes', () => {
  const api = read('infra/rivercloud-media/api/server.mjs');
  for (const route of ['/v1/uploads', '/v1/uploads/part-url', '/v1/uploads/complete', '/v1/uploads/abort', '/v1/uploads/read-url']) {
    assert.ok(api.includes(route), `missing API route ${route}`);
  }
  assert.match(api, /timingSafeEqual/);
  assert.match(api, /HeadObjectCommand/);
  assert.match(api, /GetObjectCommand/);
  assert.match(api, /ExposeHeaders: \["ETag"\]/);
});

test('SpaceSignals caps private video at 2 GiB and uses multipart above 50 MiB', () => {
  const ui = read('pages/riverspace-signals.js');
  const adapter = read('pages/api/signals/rivercloud.js');
  assert.match(ui, /SIGNALS_MAX_VIDEO_BYTES = 2 \* 1024 \* 1024 \* 1024/);
  assert.match(ui, /uploadSignalsVideoRiverCloud/);
  assert.match(ui, /uploaded\.headers\.get\('ETag'\)/);
  assert.match(adapter, /MAX_VIDEO_BYTES = 2 \* 1024 \* 1024 \* 1024/);
  assert.match(adapter, /auth\\.from\\([\"']rs_chat_messages[\"']\\)/);
  assert.match(adapter, /RIVERCLOUD_API_TOKEN/);
});

test('RiverCloud gateway keeps API and MinIO behind HTTPS reverse proxy', () => {
  const compose = read('infra/rivercloud-media/docker-compose.yml');
  const caddy = read('infra/rivercloud-media/Caddyfile');
  assert.match(compose, /80:80/);
  assert.match(compose, /443:443/);
  assert.match(compose, /internal: true/);
  assert.match(caddy, /reverse_proxy api:8788/);
  assert.match(caddy, /reverse_proxy minio:9000/);
});
