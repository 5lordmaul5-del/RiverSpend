import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMigration, migrationChecksum, runMigrations } from './migrate.mjs';

function fakeClient(initial = {}) {
  const ledger = new Map(Object.entries(initial));
  const executed = [];
  let ledgerExists = ledger.size > 0;
  return {
    ledger,
    executed,
    async query(sql, params = []) {
      if (sql.includes("to_regclass('riverdb.schema_migrations')")) {
        return { rows: [{ ledger: ledgerExists ? 'riverdb.schema_migrations' : null }] };
      }
      if (sql.startsWith('SELECT checksum FROM riverdb.schema_migrations')) {
        const row = ledger.has(params[0]) ? { checksum: ledger.get(params[0]) } : null;
        return { rows: row ? [row] : [] };
      }
      if (sql.startsWith('UPDATE riverdb.schema_migrations SET checksum')) {
        ledger.set(params[1], params[0]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.startsWith('-- migration ')) {
        const version = sql.match(/^-- migration (\d{3})/)[1];
        executed.push(version);
        ledgerExists = true;
        ledger.set(version, null);
        return { rows: [] };
      }
      throw new Error(`Unexpected SQL in fake client: ${sql.slice(0, 60)}`);
    }
  };
}

const migrations = [
  { file: '001_foundation.sql', version: '001', sql: '-- migration 001\nSELECT 1;' },
  { file: '002_roles.sql', version: '002', sql: '-- migration 002\nSELECT 2;' }
];

test('checksum is stable for identical migration content', () => {
  assert.equal(migrationChecksum('SELECT 1;'), migrationChecksum('SELECT 1;'));
  assert.notEqual(migrationChecksum('SELECT 1;'), migrationChecksum('SELECT 2;'));
});

test('applies pending migrations once and records checksums', async () => {
  const client = fakeClient();
  const first = await runMigrations({ client, migrations });
  const second = await runMigrations({ client, migrations });

  assert.deepEqual(first.map((item) => item.state), ['applied', 'applied']);
  assert.deepEqual(second.map((item) => item.state), ['applied', 'applied']);
  assert.deepEqual(client.executed, ['001', '002']);
  assert.equal(client.ledger.get('001'), migrationChecksum(migrations[0].sql));
  assert.equal(client.ledger.get('002'), migrationChecksum(migrations[1].sql));
});

test('refuses a migration whose applied checksum changed', () => {
  assert.throws(
    () => classifyMigration({ checksum: 'old-checksum' }, 'new-checksum'),
    /checksum differs/
  );
});

test('refuses legacy applied migrations without a checksum', () => {
  assert.throws(
    () => classifyMigration({ checksum: null }, 'expected-checksum'),
    /manual review/
  );
});

test('refuses a missing ledger for migrations after foundation', async () => {
  const client = fakeClient();
  await assert.rejects(
    runMigrations({ client, migrations: [migrations[1]] }),
    /ledger is missing/
  );
});
