import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionRuntimeRole, validateProvisionTarget } from './provision-runtime-role.mjs';

const validUrl = 'postgresql://admin:placeholder@db.ymwmjmzspsdjvulkyuyw.supabase.co:5432/postgres';
const password = 'a'.repeat(48);

test('accepts only the explicitly confirmed isolated preview database target', () => {
  assert.equal(validateProvisionTarget({
    connectionString: validUrl,
    confirmation: 'spacesignals-preview-isolated',
    password
  }), true);
  assert.throws(() => validateProvisionTarget({
    connectionString: 'postgresql://admin:secret@db.production.supabase.co:5432/postgres',
    confirmation: 'spacesignals-preview-isolated',
    password
  }), /Refusing to provision/);
  assert.throws(() => validateProvisionTarget({
    connectionString: validUrl,
    confirmation: 'production',
    password
  }), /Explicit isolated-preview confirmation/);
  assert.throws(() => validateProvisionTarget({
    connectionString: validUrl,
    confirmation: 'spacesignals-preview-isolated',
    password: 'short'
  }), /at least 32 characters/);
});

function fakeClient({ existing = false, member = false } = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('current_database()')) {
        return { rows: [{ database_name: 'postgres', current_role: 'postgres', rolsuper: true, rolcreaterole: true }] };
      }
      if (sql.includes('FROM pg_roles WHERE rolname = $1')) {
        return { rows: existing ? [{
          rolcanlogin: true, rolsuper: false, rolcreatedb: false, rolcreaterole: false,
          rolreplication: false, rolinherit: true, rolconnlimit: 10
        }] : [] };
      }
      if (sql.includes('SELECT format(')) return { rows: [{ sql: 'CREATE ROLE riverdb_runtime LOGIN ...' }] };
      if (sql.includes('pg_has_role($1')) return { rows: [{ is_member: member }] };
      if (sql.includes('GRANT riverdb_app')) return { rows: [] };
      if (sql.includes('pg_has_role(r.oid')) return { rows: [{
        rolcanlogin: true, rolsuper: false, rolcreatedb: false, rolcreaterole: false,
        rolreplication: false, rolinherit: true, rolconnlimit: 10, is_app_member: true
      }] };
      return { rows: [] };
    }
  };
}

test('creates a least-privilege runtime login and grants only riverdb_app membership', async () => {
  const client = fakeClient();
  const result = await provisionRuntimeRole({ client, password });
  assert.deepEqual(result, {
    role: 'riverdb_runtime', created: true, memberOf: 'riverdb_app', connectionLimit: 10
  });
  assert.ok(client.calls.some((call) => call.sql.includes('CREATE ROLE riverdb_runtime LOGIN')));
  assert.ok(client.calls.some((call) => call.sql === 'GRANT riverdb_app TO riverdb_runtime'));
});

test('is idempotent for a correctly provisioned role and does not rotate its password', async () => {
  const client = fakeClient({ existing: true, member: true });
  const result = await provisionRuntimeRole({ client, password });
  assert.equal(result.created, false);
  assert.ok(!client.calls.some((call) => call.sql.includes('CREATE ROLE')));
  assert.ok(!client.calls.some((call) => call.sql.includes('ALTER ROLE')));
});

test('refuses an existing runtime role with elevated or unexpected privileges', async () => {
  const client = fakeClient({ existing: true });
  client.query = async (sql) => {
    if (sql.includes('current_database()')) return { rows: [{ database_name: 'postgres', rolsuper: true, rolcreaterole: true }] };
    if (sql.includes('FROM pg_roles WHERE rolname = $1')) return { rows: [{
      rolcanlogin: true, rolsuper: true, rolcreatedb: false, rolcreaterole: false,
      rolreplication: false, rolinherit: true, rolconnlimit: 10
    }] };
    return { rows: [] };
  };
  await assert.rejects(() => provisionRuntimeRole({ client, password }), /unexpected privileges/);
});
