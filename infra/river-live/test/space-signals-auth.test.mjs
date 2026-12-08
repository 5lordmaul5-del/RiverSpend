import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSpaceSignalsPrincipal } from '../src/space-signals-auth.mjs';

const conversationId = '123e4567-e89b-42d3-a456-426614174000';

function makeAdmin({ conversation = { id: conversationId, conversation_type: 'group' }, membership = { conversation_id: conversationId, member_role: 'member' }, conversationError = null, membershipError = null } = {}) {
  return {
    from(table) {
      const state = { table, filters: [] };
      const query = {
        select() { return query; },
        eq(key, value) { state.filters.push(['eq', key, value]); return query; },
        is(key, value) { state.filters.push(['is', key, value]); return query; },
        async maybeSingle() {
          if (table === 'rs_chat_conversations') return { data: conversation, error: conversationError };
          if (table === 'rs_chat_conversation_members') return { data: membership, error: membershipError };
          throw new Error('unexpected_table');
        }
      };
      return query;
    }
  };
}

test('resolves trusted active group member from Supabase identity', async () => {
  const result = await resolveSpaceSignalsPrincipal({
    admin: makeAdmin(),
    user: { id: 'auth-user-1' },
    conversationId
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.principal, {
    authenticated: true,
    userId: 'auth-user-1',
    conversationId,
    role: 'member'
  });
});

test('maps owner and admin roles without trusting client role input', async () => {
  for (const role of ['owner', 'admin']) {
    const result = await resolveSpaceSignalsPrincipal({
      admin: makeAdmin({ membership: { conversation_id: conversationId, member_role: role } }),
      user: { id: 'auth-user-1', role: 'owner' },
      conversationId
    });
    assert.equal(result.principal.role, role);
  }
});

test('rejects missing identity, malformed conversation and non-group', async () => {
  assert.equal((await resolveSpaceSignalsPrincipal({ admin: makeAdmin(), user: null, conversationId })).error, 'unauthenticated');
  assert.equal((await resolveSpaceSignalsPrincipal({ admin: makeAdmin(), user: { id: 'u' }, conversationId: 'bad' })).error, 'invalid_conversation_id');
  assert.equal((await resolveSpaceSignalsPrincipal({
    admin: makeAdmin({ conversation: null }), user: { id: 'u' }, conversationId
  })).error, 'group_not_found');
});

test('rejects users who are not active members', async () => {
  const result = await resolveSpaceSignalsPrincipal({
    admin: makeAdmin({ membership: null }),
    user: { id: 'auth-user-2' },
    conversationId
  });
  assert.equal(result.error, 'not_active_group_member');
});

test('fails closed on database errors', async () => {
  const conversationFailure = await resolveSpaceSignalsPrincipal({
    admin: makeAdmin({ conversationError: new Error('db') }),
    user: { id: 'auth-user-1' },
    conversationId
  });
  assert.equal(conversationFailure.error, 'conversation_lookup_failed');

  const membershipFailure = await resolveSpaceSignalsPrincipal({
    admin: makeAdmin({ membershipError: new Error('db') }),
    user: { id: 'auth-user-1' },
    conversationId
  });
  assert.equal(membershipFailure.error, 'membership_lookup_failed');
});
