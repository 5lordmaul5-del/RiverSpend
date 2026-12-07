import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverDbSignalsStore } from './space-signals-store.mjs';

const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const THIRD = '33333333-3333-4333-8333-333333333333';
const CONVERSATION = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const principal = { authenticated: true, userId: OWNER };

function mockPool(handler = async () => ({ rows: [] })) {
  const calls = [];
  const client = {
    async query(sql, values = []) { calls.push({ sql, values }); return handler(sql, values); },
    release() { calls.push({ sql: 'RELEASE', values: [] }); }
  };
  return {
    calls,
    async query(sql, values = []) { calls.push({ sql, values }); return handler(sql, values); },
    async connect() { return client; }
  };
}

test('direct conversation creation normalizes user pair and creates both memberships atomically', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('INSERT INTO signals.conversations')) return { rows: [{ id: CONVERSATION, conversation_type: 'direct' }] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.createDirectConversation(principal, OTHER);
  assert.equal(result.created, true);
  assert.equal(pool.calls[0].sql, 'BEGIN');
  const create = pool.calls.find((x) => x.sql.includes('INSERT INTO signals.conversations'));
  assert.deepEqual(create.values, [OWNER, OWNER, OTHER]);
  assert.match(create.sql, /direct_user_low, direct_user_high/);
  const members = pool.calls.find((x) => x.sql.includes('INSERT INTO signals.conversation_members'));
  assert.deepEqual(members.values, [CONVERSATION, OWNER, OTHER]);
  assert.equal(pool.calls.at(-2).sql, 'COMMIT');
});

test('direct conversation refuses self-chat before database access', async () => {
  const pool = mockPool();
  const store = createRiverDbSignalsStore({ pool });
  await assert.rejects(store.createDirectConversation(principal, OWNER), /cannot_create_self_conversation/);
  assert.equal(pool.calls.length, 0);
});

test('group creation validates active members and assigns one owner', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('SELECT id FROM identity.users')) return { rows: [{ id: OTHER }, { id: THIRD }] };
    if (sql.includes('INSERT INTO signals.conversations')) return { rows: [{ id: CONVERSATION, conversation_type: 'group', group_name: 'Crew' }] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.createGroupConversation(principal, { name: ' Crew ', memberIds: [OTHER, THIRD, OTHER, OWNER] });
  assert.equal(result.member_count, 3);
  assert.equal(result.created, true);
  const ownerInsert = pool.calls.find((x) => x.sql.includes("VALUES ($1, $2, 'owner')"));
  assert.deepEqual(ownerInsert.values, [CONVERSATION, OWNER]);
  const membersInsert = pool.calls.find((x) => x.sql.includes('FROM unnest($2::uuid[])'));
  assert.deepEqual(membersInsert.values, [CONVERSATION, [OTHER, THIRD]]);
});

test('group membership mutation requires an active owner or admin', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('SELECT conversation_type FROM signals.conversations')) return { rows: [{ conversation_type: 'group' }] };
    if (sql.includes('SELECT member_role FROM signals.conversation_members')) return { rows: [{ member_role: 'member' }] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  await assert.rejects(store.addConversationMembers(principal, CONVERSATION, [OTHER]), (e) => e.code === '42501');
  assert.equal(pool.calls.at(-2).sql, 'ROLLBACK');
});

test('only the owner can transfer ownership and the new owner must be an active member', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes("member_role = 'owner'")) return { rows: [{ user_id: OWNER }] };
    if (sql.includes('SELECT user_id FROM signals.conversation_members')) return { rows: [{ user_id: OTHER }] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.transferConversationOwnership(principal, CONVERSATION, OTHER);
  assert.deepEqual(result, { owner_id: OTHER, previous_owner_id: OWNER });
  assert.equal(pool.calls.filter((x) => x.sql.includes('SET member_role')).length, 2);
});

test('group owner must transfer ownership before leaving', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('SELECT conversation_type FROM signals.conversations')) return { rows: [{ conversation_type: 'group' }] };
    if (sql.includes('SELECT member_role FROM signals.conversation_members')) return { rows: [{ member_role: 'owner' }] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  await assert.rejects(store.leaveConversation(principal, CONVERSATION), (e) => e.code === '23514');
  assert.equal(pool.calls.at(-2).sql, 'ROLLBACK');
});

test('member removal never physically deletes membership history', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('SELECT conversation_type FROM signals.conversations')) return { rows: [{ conversation_type: 'group' }] };
    if (sql.includes('SELECT member_role FROM signals.conversation_members')) {
      return { rows: sql.includes('user_id = $2') && sql.includes('FOR UPDATE')
        ? (pool.calls.filter((x) => x.sql.includes('SELECT member_role FROM signals.conversation_members')).length === 1
          ? [{ member_role: 'owner' }] : [{ member_role: 'member' }]) : [] };
    }
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  await store.removeConversationMember(principal, CONVERSATION, OTHER);
  assert.ok(pool.calls.some((x) => x.sql.includes('SET left_at = now()')));
  assert.ok(!pool.calls.some((x) => /DELETE FROM signals\.conversation_members/.test(x.sql)));
});

test('reopening a direct conversation reactivates only the requesting member', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('SELECT id, conversation_type, group_name, created_by')) {
      return { rows: [{ id: CONVERSATION, conversation_type: 'direct', created_by: OTHER }] };
    }
    if (sql.includes('SELECT member_role FROM signals.conversation_members')) {
      return { rows: [{ member_role: 'member' }] };
    }
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.createDirectConversation(principal, OTHER);
  assert.equal(result.created, false);
  assert.equal(result.id, CONVERSATION);
  assert.ok(pool.calls.some((x) => x.sql.includes('left_at = NULL')));
  assert.deepEqual(pool.calls.find((x) => x.sql.includes('VALUES ($1, $2, \'member\')')).values, [CONVERSATION, OWNER]);
});
