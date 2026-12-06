import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  parseSignalMessage,
  validateSignalMessage,
  RIVERLIVE_PROTOCOL_VERSION,
  RIVERLIVE_MAX_MESSAGE_BYTES
} from '../src/protocol.mjs';

const validJoin = {
  version: RIVERLIVE_PROTOCOL_VERSION,
  requestId: 'req_01',
  action: 'room.join',
  roomId: 'conversation_123',
  participantId: 'user_456',
  payload: {}
};

test('accepts a valid versioned room join envelope', () => {
  assert.equal(validateSignalMessage(validJoin).ok, true);
});

test('rejects unknown fields and unsupported protocol versions', () => {
  assert.equal(validateSignalMessage({ ...validJoin, admin: true }).error, 'unknown_field');
  assert.equal(validateSignalMessage({ ...validJoin, version: 99 }).error, 'unsupported_version');
});

test('rejects unsupported actions and missing room identifiers', () => {
  assert.equal(validateSignalMessage({ ...validJoin, action: 'server.shutdown' }).error, 'unsupported_action');
  assert.equal(validateSignalMessage({ ...validJoin, roomId: undefined }).error, 'room_id_required');
});

test('rejects malformed identifiers and non-object payloads', () => {
  assert.equal(validateSignalMessage({ ...validJoin, requestId: 'bad id' }).error, 'invalid_request_id');
  assert.equal(validateSignalMessage({ ...validJoin, payload: [] }).error, 'invalid_payload');
});

test('parses JSON and rejects invalid or oversized messages', () => {
  assert.equal(parseSignalMessage(JSON.stringify(validJoin)).ok, true);
  assert.equal(parseSignalMessage('{broken').error, 'invalid_json');
  assert.equal(parseSignalMessage('x'.repeat(RIVERLIVE_MAX_MESSAGE_BYTES + 1)).error, 'message_too_large');
});

test('documents that protocol validation is not authentication', async () => {
  const source = await readFile(new URL('../src/protocol.mjs', import.meta.url), 'utf8');
  assert.match(source, /Authentication and authorization must still be performed by the server/);
});
