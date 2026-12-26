import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSignalsUser } from '../lib/signals-auth-session.js';

test('riutilizza la sessione esistente senza creare un nuovo ospite', async () => {
  const user = { id: 'existing-user' };
  let signIns = 0;
  const auth = {
    async getSession() { return { data: { session: { user } }, error: null }; },
    async signInAnonymously() { signIns++; return { data: { user: { id: 'new-user' } }, error: null }; }
  };
  assert.equal((await ensureSignalsUser(auth)).id, 'existing-user');
  assert.equal(signIns, 0);
});

test('accorpa accessi ospite simultanei in una sola creazione', async () => {
  let signIns = 0;
  let storedUser = null;
  const auth = {
    async getSession() { return { data: { session: storedUser ? { user: storedUser } : null }, error: null }; },
    async signInAnonymously() {
      signIns++;
      await new Promise(resolve => setTimeout(resolve, 10));
      storedUser = { id: 'single-guest' };
      return { data: { user: storedUser }, error: null };
    }
  };
  const users = await Promise.all([
    ensureSignalsUser(auth),
    ensureSignalsUser(auth),
    ensureSignalsUser(auth)
  ]);
  assert.equal(signIns, 1);
  assert.deepEqual(users.map(user => user.id), ['single-guest', 'single-guest', 'single-guest']);
});

test('consente un nuovo tentativo dopo un errore, senza bloccare il flusso', async () => {
  let attempts = 0;
  const auth = {
    async getSession() { return { data: { session: null }, error: null }; },
    async signInAnonymously() {
      attempts++;
      if (attempts === 1) return { data: {}, error: new Error('temporarily unavailable') };
      return { data: { user: { id: 'retry-user' } }, error: null };
    }
  };
  await assert.rejects(ensureSignalsUser(auth), /temporarily unavailable/);
  assert.equal((await ensureSignalsUser(auth)).id, 'retry-user');
  assert.equal(attempts, 2);
});
