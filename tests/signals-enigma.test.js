import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { File } from 'node:buffer';
import {
  ensureEnigmaDevice, encryptEnigmaText, decryptEnigmaText,
  encryptEnigmaFile, decryptEnigmaFile, isEnigmaCiphertext, isEnigmaConsentActive
} from '../lib/signals-enigma.js';

const DB_NAME = 'riverspace-signals-enigma';

test('ENIGMA consent is strictly scoped to the active conversation', () => {
  const stale = [
    { conversation_id: 'old-chat', user_id: 'alice', revoked_at: null },
    { conversation_id: 'old-chat', user_id: 'bob', revoked_at: null }
  ];
  assert.equal(isEnigmaConsentActive(stale, 'new-chat', 'alice', 'bob'), false);
  assert.equal(isEnigmaConsentActive(stale, 'old-chat', 'alice', 'bob'), true);
  assert.equal(isEnigmaConsentActive(stale, 'old-chat', 'alice'), true);
  assert.equal(isEnigmaConsentActive(stale, 'old-chat', 'alice', ''), false);
  assert.equal(isEnigmaConsentActive([{ ...stale[1], revoked_at: '2026-12-01T00:00:00Z' }, stale[0]], 'old-chat', 'alice', 'bob'), false);
});

function fakeIndexedDB() {
  const databases = new Map();
  return {
    open(name) {
      const request = {};
      queueMicrotask(() => {
        let db = databases.get(name);
        const fresh = !db;
        if (!db) {
          db = {
            store: new Map(),
            createObjectStore() {},
            close() {},
            transaction(_store, mode) {
              const tx = {
                mode, oncomplete: null, onerror: null,
                objectStore() {
                  return {
                    get(key) {
                      const result = {};
                      queueMicrotask(() => {
                        result.result = db.store.get(key);
                        result.onsuccess?.();
                      });
                      return result;
                    },
                    put(value, key) {
                      db.store.set(key, value);
                      queueMicrotask(() => tx.oncomplete?.());
                    }
                  };
                }
              };
              return tx;
            }
          };
          databases.set(name, db);
        }
        request.result = db;
        if (fresh) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
    inspect(name, key) { return databases.get(name)?.store.get(key); }
  };
}

function installDeviceContext() {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  globalThis.btoa = value => Buffer.from(value, 'binary').toString('base64');
  globalThis.atob = value => Buffer.from(value, 'base64').toString('binary');
  globalThis.indexedDB = fakeIndexedDB();
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value))
  };
}

function mockSupabase() {
  const rows = new Map();
  return {
    from(table) {
      if (table !== 'rs_chat_device_keys') throw new Error('Unexpected table: ' + table);
      return {
        upsert(row) {
          rows.set(row.user_id + ':' + row.device_id, row);
          return Promise.resolve({ error: null });
        },
        select() {
          let userId;
          const query = {
            eq(column, value) { if (column === 'user_id') userId = value; return query; },
            then(resolve, reject) {
              return Promise.resolve({
                data: [...rows.values()]
                  .filter(row => row.user_id === userId)
                  .map(row => ({ public_key: row.public_key, device_id: row.device_id })),
                error: null
              }).then(resolve, reject);
            }
          };
          return query;
        }
      };
    }
  };
}

test('ENIGMA text/file round-trip between simulated devices; non-extractable keys and tamper rejection', async () => {
  const supabase = mockSupabase();
  const conversationId = 'signals-test-conversation';

  installDeviceContext();
  const alice = await ensureEnigmaDevice(supabase, 'alice');
  const aliceContext = { indexedDB: globalThis.indexedDB, localStorage: globalThis.localStorage };
  assert.equal(aliceContext.indexedDB.inspect(DB_NAME, 'alice:' + alice.deviceId).privateKey.extractable, false);

  installDeviceContext();
  const bob = await ensureEnigmaDevice(supabase, 'bob');
  const bobContext = { indexedDB: globalThis.indexedDB, localStorage: globalThis.localStorage };
  assert.equal(bobContext.indexedDB.inspect(DB_NAME, 'bob:' + bob.deviceId).privateKey.extractable, false);

  installDeviceContext();
  Object.assign(globalThis, aliceContext);
  const clearText = 'Messaggio privato RiverSignals';
  const encrypted = await encryptEnigmaText(supabase, 'alice', conversationId, 'bob', bob.deviceId, clearText);
  assert.ok(isEnigmaCiphertext(encrypted));
  assert.ok(!encrypted.includes(clearText));

  installDeviceContext();
  Object.assign(globalThis, bobContext);
  assert.equal(await decryptEnigmaText(supabase, 'bob', conversationId, 'alice', alice.deviceId, encrypted), clearText);

  const reply = await encryptEnigmaText(supabase, 'bob', conversationId, 'alice', alice.deviceId, 'Risposta cifrata');
  installDeviceContext();
  Object.assign(globalThis, aliceContext);
  assert.equal(await decryptEnigmaText(supabase, 'alice', conversationId, 'bob', bob.deviceId, reply), 'Risposta cifrata');

  const file = new File([new TextEncoder().encode('file payload')], 'test.txt', { type: 'text/plain' });
  const encryptedFile = await encryptEnigmaFile(supabase, 'alice', conversationId, 'bob', bob.deviceId, file);
  assert.equal(encryptedFile.blob.type, 'application/octet-stream');
  assert.ok(encryptedFile.blob.size > file.size);

  installDeviceContext();
  Object.assign(globalThis, bobContext);
  const decryptedFile = await decryptEnigmaFile(supabase, 'bob', conversationId, 'alice', alice.deviceId, encryptedFile.blob, encryptedFile.envelope);
  assert.equal(await decryptedFile.blob.text(), 'file payload');
  assert.deepEqual(decryptedFile.meta, { name: 'test.txt', mime: 'text/plain', size: file.size });

  await assert.rejects(() => decryptEnigmaText(supabase, 'bob', 'different-conversation', 'alice', alice.deviceId, encrypted));
  const envelope = JSON.parse(encrypted.slice('ENIGMA1:'.length));
  const bytes = Buffer.from(envelope.data, 'base64');
  bytes[0] ^= 1;
  envelope.data = bytes.toString('base64');
  await assert.rejects(() => decryptEnigmaText(supabase, 'bob', conversationId, 'alice', alice.deviceId, 'ENIGMA1:' + JSON.stringify(envelope)));
});
