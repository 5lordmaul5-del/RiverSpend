import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverLiveClient } from '../src/browser-sdk.mjs';

test('browser SDK adapter injects mediasoup Device into RiverLive client', async () => {
  const previousWindow = globalThis.window;
  globalThis.window = {};
  class Device {
    async load() {}
    canProduce() { return true; }
    createSendTransport() { return { id: 'send', on() {}, close() {} }; }
    createRecvTransport() { return { id: 'recv', on() {}, close() {} }; }
  }
  let imported = false;
  const client = await createRiverLiveClient({
    signalingUrl: 'https://media.example.test',
    accessToken: 'token',
    roomId: '00000000-0000-4000-8000-000000000001',
    fetchImpl: async () => ({ ok: true, json: async () => ({ rtpCapabilities: { codecs: [] } }) })
  }, async () => {
    imported = true;
    return { Device };
  });
  assert.equal(imported, true);
  assert.equal(typeof client.connect, 'function');
  if (previousWindow === undefined) delete globalThis.window;
  else globalThis.window = previousWindow;
});

test('browser SDK adapter rejects server-side execution before importing package', async () => {
  const previousWindow = globalThis.window;
  delete globalThis.window;
  let imported = false;
  await assert.rejects(() => createRiverLiveClient({}, async () => {
    imported = true;
    return {};
  }), /riverlive_browser_environment_required/);
  assert.equal(imported, false);
  if (previousWindow !== undefined) globalThis.window = previousWindow;
});
