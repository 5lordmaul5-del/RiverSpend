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
  assert.match(adapter, /rs_chat_messages/);
  assert.match(adapter, /RIVERCLOUD_API_TOKEN/);
});

test('RiverVideo compression has a private queue, isolated FFmpeg worker and bounded profiles', () => {
  const api = read('infra/rivercloud-media/api/server.mjs');
  const worker = read('infra/rivercloud-media/api/worker.mjs');
  const compose = read('infra/rivercloud-media/docker-compose.yml');
  assert.match(api, /\/v1\/compress\/jobs/);
  assert.match(api, /\/v1\/compress\/jobs\/status/);
  assert.match(api, /compressionQueue\.add/);
  assert.match(worker, /spawn\("ffmpeg"/);
  assert.match(worker, /high: \{ target: 524288000/);
  assert.match(worker, /balanced: \{ target: 262144000/);
  assert.match(worker, /data_saver: \{ target: 52428800/);
  assert.match(worker, /sourceKey\.startsWith/);
  assert.match(compose, /compressor:/);
  assert.match(compose, /redis:/);
  assert.match(compose, /read_only: true/);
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


test('RiverCloud R2 deployment uses private S3 storage and keeps compute separate', () => {
  const compose = read('infra/rivercloud-media/docker-compose.r2.yml');
  const caddy = read('infra/rivercloud-media/Caddyfile.r2');
  const env = read('infra/rivercloud-media/.env.r2.example');
  const guide = read('infra/rivercloud-media/R2-DEPLOYMENT.md');
  assert.match(compose, /R2_S3_ENDPOINT/);
  assert.match(compose, /R2_ACCESS_KEY_ID/);
  assert.match(compose, /R2_SECRET_ACCESS_KEY/);
  assert.match(compose, /compressor:/);
  assert.match(compose, /redis:/);
  assert.match(compose, /S3_PUBLIC_ENDPOINT/);
  assert.match(compose, /internal: true/);
  assert.doesNotMatch(compose, /minio:/);
  assert.match(caddy, /reverse_proxy api:8788/);
  assert.doesNotMatch(caddy, /reverse_proxy minio/);
  assert.match(env, /R2_BUCKET=rivercloud-media/);
  assert.match(guide, /R2 is storage only|R2 stores objects/i);
  assert.match(guide, /Linux host/i);
});
