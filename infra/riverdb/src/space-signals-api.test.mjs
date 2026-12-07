import test from 'node:test';
import assert from 'node:assert/strict';
import { mapRiverDbError } from '../../../lib/riverdb/signals-runtime.mjs';

test('RiverDB API maps missing runtime configuration to a safe 503', () => {
  assert.deepEqual(mapRiverDbError({ code: 'riverdb_not_configured' }), {
    status: 503,
    message: 'RiverDB non è ancora collegato a questo ambiente.'
  });
});

test('RiverDB API does not expose database errors to callers', () => {
  assert.deepEqual(mapRiverDbError({ code: 'ECONNREFUSED', message: 'secret host detail' }), {
    status: 503,
    message: 'RiverDB non è al momento raggiungibile.'
  });
});

test('RiverDB API maps authorization failures without leaking SQL details', () => {
  assert.deepEqual(mapRiverDbError({ code: '42501', detail: 'private database detail' }), {
    status: 403,
    message: 'Non hai accesso a questa conversazione.'
  });
});
