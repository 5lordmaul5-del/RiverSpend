import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areMediaTransportsConnected,
  hasFailedMediaTransport
} from '../src/connection-state.mjs';

test('requires both send and receive transports to be connected', () => {
  assert.equal(areMediaTransportsConnected({ send: 'connected', recv: 'connected' }), true);
  assert.equal(areMediaTransportsConnected({ send: 'connected', recv: 'new' }), false);
  assert.equal(areMediaTransportsConnected({ send: 'connected', recv: 'disconnected' }), false);
  assert.equal(areMediaTransportsConnected(null), false);
});

test('detects a failed or disconnected transport independently in either direction', () => {
  assert.equal(hasFailedMediaTransport({ send: 'failed', recv: 'connected' }), true);
  assert.equal(hasFailedMediaTransport({ send: 'connected', recv: 'disconnected' }), true);
  assert.equal(hasFailedMediaTransport({ send: 'new', recv: 'connecting' }), false);
  assert.equal(hasFailedMediaTransport(null), false);
});

test('does not request another retry after both transports recover', () => {
  const states = { send: 'connected', recv: 'connected' };
  assert.equal(areMediaTransportsConnected(states), true);
  assert.equal(hasFailedMediaTransport(states), false);
});
