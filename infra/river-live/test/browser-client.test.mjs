import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverLiveBrowserClient } from '../src/browser-client.mjs';

const roomId = '10000000-0000-4000-8000-000000000001';

test('browser client loads authorized router capabilities and creates send/receive transports', async () => {
  const calls = [];
  class FakeTransport {
    constructor(options) { this.id = options.id; this.handlers = {}; }
    on(name, handler) { this.handlers[name] = handler; }
    close() { this.closed = true; }
  }
  class FakeDevice {
    async load({ routerRtpCapabilities }) { this.loaded = routerRtpCapabilities.codecs.length > 0; }
    canProduce(kind) { return kind === 'audio' || kind === 'video'; }
    createSendTransport(options) { return new FakeTransport(options); }
    createRecvTransport(options) { return new FakeTransport(options); }
  }
  const fetchImpl = async (url, options) => {
    const action = url.split('/').pop();
    calls.push({ action, options });
    const body = action === 'router.capabilities'
      ? { rtpCapabilities: { codecs: [{ mimeType: 'audio/opus' }] } }
      : { transport: { id: action === 'transport.create' ? 'transport-' + JSON.parse(options.body).direction : undefined } };
    return { ok: true, json: async () => body };
  };
  const client = createRiverLiveBrowserClient({
    Device: FakeDevice, signalingUrl: 'https://media.example.test', accessToken: 'token',
    roomId, fetchImpl
  });
  const result = await client.connect();
  assert.equal(result.canSendAudio, true);
  assert.equal(result.canSendVideo, true);
  assert.deepEqual(calls.map((call) => call.action), ['router.capabilities', 'transport.create', 'transport.create']);
  assert.ok(calls.every((call) => call.options.headers.Authorization === 'Bearer token'));
});

test('browser client rejects invalid signaling configuration and closes local transports', async () => {
  assert.throws(() => createRiverLiveBrowserClient({}), /configuration_required/);
  const closed = [];
  class FakeTransport {
    constructor(options) { this.id = options.id; }
    on() {}
    close() { closed.push(this.id); }
  }
  class FakeDevice {
    async load() {}
    canProduce() { return true; }
    createSendTransport(options) { return new FakeTransport(options); }
    createRecvTransport(options) { return new FakeTransport(options); }
  }
  const client = createRiverLiveBrowserClient({
    Device: FakeDevice, signalingUrl: 'https://media.example.test/', accessToken: 'token',
    roomId, fetchImpl: async (url) => ({
      ok: true,
      json: async () => url.endsWith('/router.capabilities')
        ? { rtpCapabilities: { codecs: [] } }
        : { transport: { id: 't-' + closed.length } }
    })
  });
  await client.connect();
  await client.close();
  assert.equal(closed.length, 2);
});


test('discovers and consumes a remote producer, then resumes its consumer', async () => {
  const calls = [];
  class FakeTransport {
    constructor(options) { this.id = options.id; this.handlers = {}; }
    on(name, handler) { this.handlers[name] = handler; }
    async consume(options) { calls.push(['consume-local', options]); return { id: options.id, track: { kind: options.kind }, close() {} }; }
    close() {}
  }
  class FakeDevice {
    async load() { this.rtpCapabilities = { codecs: ['opus'] }; }
    canProduce() { return true; }
    createSendTransport(options) { return new FakeTransport(options); }
    createRecvTransport(options) { return new FakeTransport(options); }
  }
  const fetchImpl = async (url, options) => {
    const action = url.split('/').pop();
    calls.push([action, options?.body]);
    const body = action === 'router.capabilities' ? { rtpCapabilities: { codecs: [{ mimeType: 'audio/opus' }] } }
      : action === 'transport.create' ? { transport: { id: 'recv-transport' } }
      : action === 'producers.list' ? { producers: [{ producerId: 'remote-1', kind: 'audio', userId: 'alice' }] }
      : action === 'track.consume' ? { consumer: { id: 'consumer-1', producerId: 'remote-1', kind: 'audio', rtpParameters: {} } }
      : {};
    return { ok: true, json: async () => body };
  };
  const client = createRiverLiveBrowserClient({ Device: FakeDevice, signalingUrl: 'https://media.example.test', accessToken: 'token', roomId, fetchImpl });
  await client.connect();
  const producers = await client.listRemoteProducers();
  assert.equal(producers[0].producerId, 'remote-1');
  const consumer = await client.consumeRemoteProducer('remote-1');
  assert.equal(consumer.id, 'consumer-1');
  assert.deepEqual(calls.filter(([action]) => action !== 'consume-local').map(([action]) => action), ['router.capabilities', 'transport.create', 'transport.create', 'producers.list', 'track.consume', 'track.resume']);
});


test('publishes local audio and video tracks through the send transport', async () => {
  const produced = [];
  class FakeTransport {
    constructor(options) { this.id = options.id; this.handlers = {}; }
    on(name, handler) { this.handlers[name] = handler; }
    async produce(options) { produced.push(options.track); return { id: 'local-' + options.track.kind }; }
    close() {}
  }
  class FakeDevice {
    async load() { this.rtpCapabilities = { codecs: ['opus', 'VP8'] }; }
    canProduce(kind) { return ['audio', 'video'].includes(kind); }
    createSendTransport(options) { return new FakeTransport(options); }
    createRecvTransport(options) { return new FakeTransport(options); }
  }
  const client = createRiverLiveBrowserClient({
    Device: FakeDevice, signalingUrl: 'https://media.example.test', accessToken: 'token',
    roomId, fetchImpl: async (url, options) => ({
      ok: true,
      json: async () => url.endsWith('/router.capabilities')
        ? { rtpCapabilities: { codecs: ['opus', 'VP8'] } }
        : { transport: { id: 't-' + JSON.parse(options.body).direction } }
    })
  });
  await client.connect();
  const audio = { kind: 'audio' }, video = { kind: 'video' };
  assert.equal((await client.publishLocalTrack(audio)).id, 'local-audio');
  assert.equal((await client.publishLocalTrack(video)).id, 'local-video');
  assert.deepEqual(produced, [audio, video]);
  await assert.rejects(client.publishLocalTrack({ kind: 'data' }), /media_track_required/);
  await client.close();
});


test('deduplicates concurrent remote subscriptions and closes consumers when producer disappears', async () => {
  let consumeCalls = 0;
  let closed = 0;
  class FakeConsumer {
    constructor(options) { this.id = options.id; this.track = { kind: options.kind }; this.handlers = {}; }
    on(name, handler) { this.handlers[name] = handler; }
    close() { closed += 1; }
  }
  class FakeTransport {
    constructor(options) { this.id = options.id; }
    on() {}
    async consume(options) { consumeCalls += 1; await new Promise((resolve) => setTimeout(resolve, 5)); return new FakeConsumer(options); }
    close() {}
  }
  class FakeDevice {
    async load() { this.rtpCapabilities = { codecs: ['opus'] }; }
    canProduce() { return true; }
    createSendTransport(options) { return new FakeTransport(options); }
    createRecvTransport(options) { return new FakeTransport(options); }
  }
  const client = createRiverLiveBrowserClient({
    Device: FakeDevice, signalingUrl: 'https://media.example.test', accessToken: 'token',
    roomId, fetchImpl: async (url) => ({
      ok: true,
      json: async () => url.endsWith('/router.capabilities')
        ? { rtpCapabilities: { codecs: ['opus'] } }
        : url.endsWith('/track.consume')
          ? { consumer: { id: 'consumer-1', producerId: 'remote-1', kind: 'audio', rtpParameters: {} } }
          : { transport: { id: 'transport-' + Math.random() } }
    })
  });
  await client.connect();
  const [first, second] = await Promise.all([
    client.consumeRemoteProducer('remote-1'),
    client.consumeRemoteProducer('remote-1')
  ]);
  assert.equal(first, second);
  assert.equal(consumeCalls, 1);
  assert.equal(client.getRemoteConsumers().length, 1);
  assert.equal(client.closeRemoteProducer('remote-1'), true);
  assert.equal(closed, 1);
  assert.equal(client.getRemoteConsumers().length, 0);
  await client.close();
});


test('reports send and receive transport connection state changes and supports unsubscribe', async () => {
  const transports = [];
  class FakeTransport {
    constructor(options) { this.id = options.id; this.handlers = {}; this.connectionState = 'new'; transports.push(this); }
    on(name, handler) { this.handlers[name] = handler; }
    emit(name, value) { this.handlers[name]?.(value); }
    close() { this.closed = true; }
  }
  class FakeDevice {
    async load() { this.rtpCapabilities = { codecs: ['opus'] }; }
    canProduce() { return true; }
    createSendTransport(options) { return new FakeTransport(options); }
    createRecvTransport(options) { return new FakeTransport(options); }
  }
  const client = createRiverLiveBrowserClient({
    Device: FakeDevice, signalingUrl: 'https://media.example.test', accessToken: 'token',
    roomId, fetchImpl: async (url, options) => ({
      ok: true,
      json: async () => url.endsWith('/router.capabilities')
        ? { rtpCapabilities: { codecs: ['opus'] } }
        : { transport: { id: 'transport-' + JSON.parse(options.body).direction } }
    })
  });
  const events = [];
  const unsubscribe = client.onConnectionStateChange((event) => events.push(event));
  await client.connect();
  transports[0].emit('connectionstatechange', 'connected');
  transports[1].emit('connectionstatechange', 'disconnected');
  assert.deepEqual(events.map(({ direction, state }) => ({ direction, state })), [
    { direction: 'send', state: 'connected' },
    { direction: 'recv', state: 'disconnected' }
  ]);
  assert.deepEqual(client.getConnectionStates(), { send: 'connected', recv: 'disconnected' });
  unsubscribe();
  transports[0].emit('connectionstatechange', 'failed');
  assert.equal(events.length, 2);
  await client.close();
});
