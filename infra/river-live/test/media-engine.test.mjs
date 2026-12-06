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

function fakeMediaTransport(id) {
  return {
    id,
    closed: false,
    async connect({ dtlsParameters }) { this.dtlsParameters = dtlsParameters; },
    async produce(options) {
      const producer = { id: `producer-${id}`, kind: options.kind, closed: false, close() { this.closed = true; } };
      return producer;
    },
    async consume(options) {
      const consumer = { id: `consumer-${id}`, producerId: options.producerId, closed: false, close() { this.closed = true; } };
      return consumer;
    },
    close() { this.closed = true; }
  };
}

function fakeMediaPlane() {
  const fake = fakeMediasoup();
  const transports = [];
  fake.worker.createRouter = async () => ({
    rtpCapabilities: { codecs: ['opus', 'VP8'] },
    canConsume: ({ producerId, rtpCapabilities }) => Boolean(producerId && producerId !== 'missing' && rtpCapabilities?.codecs),
    async createWebRtcTransport(options) {
      const transport = fakeMediaTransport(`transport-${transports.length + 1}`);
      transport.options = options;
      transports.push(transport);
      return transport;
    }
  });
  return { ...fake, transports };
}

test('creates, connects and closes a WebRTC transport with configured ICE listen IPs', async () => {
  const fake = fakeMediaPlane();
  const engine = await createMediaEngine({ mediasoup: fake.mediasoup });
  await assert.rejects(engine.createWebRtcTransport(), { code: 'invalid_listen_ips' });
  const transport = await engine.createWebRtcTransport({
    listenIps: [{ ip: '10.0.0.5', announcedAddress: '203.0.113.5' }]
  });
  assert.equal(transport.options.listenIps[0].announcedAddress, '203.0.113.5');
  assert.deepEqual(await engine.connectWebRtcTransport(transport, { role: 'auto', fingerprints: [] }), { connected: true });
  assert.equal(transport.dtlsParameters.role, 'auto');
  assert.equal(engine.closeTransport(transport), true);
  assert.equal(transport.closed, true);
  assert.equal(engine.closeTransport(transport), false);
  await engine.close();
});

test('publishes and consumes audio/video tracks only on owned transports', async () => {
  const fake = fakeMediaPlane();
  const engine = await createMediaEngine({ mediasoup: fake.mediasoup });
  const send = await engine.createWebRtcTransport({ listenIps: [{ ip: '127.0.0.1' }] });
  const receive = await engine.createWebRtcTransport({ listenIps: [{ ip: '127.0.0.1' }] });
  const producer = await engine.produce(send, { kind: 'audio', rtpParameters: { codecs: [] } });
  assert.equal(producer.kind, 'audio');
  const consumer = await engine.consume(receive, {
    producerId: producer.id,
    rtpCapabilities: { codecs: ['opus'] }
  });
  assert.equal(consumer.producerId, producer.id);
  assert.deepEqual(engine.resourceCounts, { transports: 2, producers: 1, consumers: 1 });
  await assert.rejects(engine.consume(receive, { producerId: 'missing', rtpCapabilities: { codecs: ['opus'] } }), { code: 'cannot_consume' });
  await engine.close();
  assert.equal(producer.closed, true);
  assert.equal(consumer.closed, true);
  assert.equal(fake.worker.closed, true);
  assert.deepEqual(engine.resourceCounts, { transports: 0, producers: 0, consumers: 0 });
});

test('rejects transports that belong to another engine', async () => {
  const first = fakeMediaPlane();
  const second = fakeMediaPlane();
  const engineA = await createMediaEngine({ mediasoup: first.mediasoup });
  const engineB = await createMediaEngine({ mediasoup: second.mediasoup });
  const foreignTransport = await engineB.createWebRtcTransport({ listenIps: [{ ip: '127.0.0.1' }] });
  await assert.rejects(engineA.connectWebRtcTransport(foreignTransport, { fingerprints: [] }), { code: 'unknown_transport' });
  await engineA.close();
  await engineB.close();
});
