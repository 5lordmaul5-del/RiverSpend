import http from 'node:http';
import { createMediasoupMediaEngine } from './media-engine.mjs';
import { createRiverLiveRuntime } from './runtime.mjs';

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const mediaEnabled = process.env.RIVERLIVE_MEDIA_ENABLED === 'true';
let mediaEngine = null;
let runtime = null;
let startupError = null;

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    const ready = Boolean(mediaEngine && runtime);
    res.writeHead(ready || !mediaEnabled ? 200 : 503, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    });
    res.end(JSON.stringify({
      service: 'river-live',
      status: ready || !mediaEnabled ? 'ok' : 'degraded',
      mode: ready ? 'authenticated-media-runtime' : 'control-plane-scaffold',
      mediaEngine: ready ? 'mediasoup-ready' : mediaEnabled ? 'failed' : 'not-configured',
      signaling: ready ? 'authenticated-http-ready' : 'not-configured',
      routerCount: mediaEngine ? 1 : 0,
      error: startupError
    }));
    return;
  }

  if (mediaEnabled && runtime && req.url?.startsWith('/rooms/')) {
    await runtime.mediaHandler(req, res);
    return;
  }

  res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

async function start() {
  if (mediaEnabled) {
    try {
      const rtcMinPort = Number(process.env.RIVERLIVE_RTC_MIN_PORT || 40000);
      const rtcMaxPort = Number(process.env.RIVERLIVE_RTC_MAX_PORT || 40100);
      mediaEngine = await createMediasoupMediaEngine({ rtcMinPort, rtcMaxPort });
      runtime = createRiverLiveRuntime({ mediaEngine });
    } catch (error) {
      startupError = error?.message === 'riverlive_runtime_configuration_incomplete'
        ? 'runtime_configuration_incomplete'
        : error?.code || 'media_runtime_start_failed';
      console.error('RiverLive runtime failed to start:', error?.message || error);
      await mediaEngine?.close().catch(() => {});
      process.exitCode = 1;
      return;
    }
  }

  server.listen(port, host, () => {
    console.log(`RiverLive listening on ${host}:${port}; media=${runtime ? 'authenticated-runtime-ready' : 'disabled'}`);
  });
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  try {
    if (runtime) await runtime.close();
    else await mediaEngine?.close();
  } catch {}
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
void start();
