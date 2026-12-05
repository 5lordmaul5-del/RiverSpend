import http from 'node:http';
import { createMediasoupMediaEngine } from './media-engine.mjs';

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const mediaEnabled = process.env.RIVERLIVE_MEDIA_ENABLED === 'true';
let mediaEngine = null;
let mediaEngineError = null;

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    const ready = Boolean(mediaEngine);
    res.writeHead(ready || !mediaEnabled ? 200 : 503, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      service: 'river-live',
      status: ready || !mediaEnabled ? 'ok' : 'degraded',
      mode: ready ? 'media-worker-ready' : 'control-plane-scaffold',
      mediaEngine: ready ? 'mediasoup-ready' : mediaEnabled ? 'failed' : 'not-configured',
      routerCount: mediaEngine ? 1 : 0,
      error: mediaEngineError
    }));
    return;
  }

  res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

async function start() {
  if (mediaEnabled) {
    try {
      mediaEngine = await createMediasoupMediaEngine({
        rtcMinPort: Number(process.env.RIVERLIVE_RTC_MIN_PORT || 40000),
        rtcMaxPort: Number(process.env.RIVERLIVE_RTC_MAX_PORT || 40100)
      });
    } catch (error) {
      mediaEngineError = error?.code || 'media_engine_start_failed';
      console.error('RiverLive media engine failed to start:', error?.message || error);
      process.exitCode = 1;
      return;
    }
  }

  server.listen(port, host, () => {
    console.log(`RiverLive listening on ${host}:${port}; media=${mediaEngine ? 'mediasoup-ready' : 'disabled'}`);
  });
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  try { await mediaEngine?.close(); } catch {}
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
void start();
