import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaEngine } from '../src/media-engine.mjs';

function fakeMediasoup({ failRouter = false } = {}) {
  const calls = [];
  const worker = {
    closed: false,
    on(event, handler) { calls.push(['on', event, handler]); },
    async createRouter(options) {
      calls.push(['createRouter', options]);
      if (failRouter) throw new Error('router failed');
      return { rtpCapabilities: { codecs: ['opus', 'VP8'] } };
    },
    close() { this.closed = true; calls.push(['close']); }
  };
  return {
    calls,
    worker,
    mediasoup: { async createWorker(options) { calls.push(['createWorker', options]); return worker; } }
  };
}

test('starts a mediasoup worker and audio/video router with bounded UDP ports', async () => {
  const fake = fakeMediasoup();
  const engine = await createMediaEngine({ mediasoup: fake.mediasoup, rtcMinPort: 41000, rtcMaxPort: 41100 });
  assert.equal(engine.rtpCapabilities.codecs.length, 2);
  assert.deepEqual(fake.calls[0], ['createWorker', { logLevel: 'warn', rtcMinPort: 41000, rtcMaxPort: 41100 }]);
  assert.equal(fake.calls[1][0], 'createRouter');
  await engine.close();
  await engine.close();
  assert.equal(fake.worker.closed, true);
  assert.equal(fake.calls.filter(([name]) => name === 'close').length, 1);
});

test('rejects invalid RTC port ranges before starting a worker', async () => {
  const fake = fakeMediasoup();
  await assert.rejects(createMediaEngine({ mediasoup: fake.mediasoup, rtcMinPort: 900, rtcMaxPort: 800 }), { code: 'invalid_rtc_port_range' });
  assert.equal(fake.calls.length, 0);
});

test('closes the worker if router creation fails', async () => {
  const fake = fakeMediasoup({ failRouter: true });
  await assert.rejects(createMediaEngine({ mediasoup: fake.mediasoup }), /router failed/);
  assert.equal(fake.worker.closed, true);
});

test('requires a mediasoup worker factory', async () => {
  await assert.rejects(createMediaEngine(), { code: 'mediasoup_unavailable' });
});
