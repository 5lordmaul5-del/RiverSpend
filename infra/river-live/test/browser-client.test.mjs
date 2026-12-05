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
