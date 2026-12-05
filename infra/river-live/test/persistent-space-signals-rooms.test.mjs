import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersistentSpaceSignalsRoomService } from '../src/persistent-space-signals-rooms.mjs';

const conversationId = '123e4567-e89b-42d3-a456-426614174000';
const user = (id) => ({ id });

function makeAdmin(members) {
  return {
    from(table) {
      const filters = [];
      const query = {
        select() { return query; },
        eq(key, value) { filters.push(['eq', key, value]); return query; },
        is(key, value) { filters.push(['is', key, value]); return query; },
        async maybeSingle() {
          if (table === 'rs_chat_conversations') return { data: { id: conversationId, conversation_type: 'group' }, error: null };
          const id = filters.find(([kind, key]) => kind === 'eq' && key === 'user_id')?.[2];
          return { data: members.has(id) ? { conversation_id: conversationId, member_role: members.get(id) } : null, error: null };
        }
      };
      return query;
    }
  };
}

function makeStore() {
  const rooms = new Map();
  const calls = [];
  return {
    calls,
    async create(principal, { conversationId: groupId }) {
      calls.push(['create', principal.userId]);
      const room = { roomId: 'room-1', conversationId: groupId, participants: [{ userId: principal.userId, role: 'owner' }] };
      rooms.set('room-1', room);
      return { ok: true, room };
    },
    async get(id) { return rooms.get(id) || null; },\n    async findActive(principal, groupId) { calls.push(['findActive', principal.userId, groupId]); return { ok: true, room: null }; },
    async join(principal, id) { calls.push(['join', principal.userId]); return { ok: true, room: rooms.get(id) }; },
    async leave(principal, id) { calls.push(['leave', principal.userId]); return { ok: true, closed: false }; },
    async touch(principal, id) { calls.push(['touch', principal.userId]); return { ok: true }; },
    async setMuted(principal, id, target, muted) { calls.push(['mute', principal.userId, target, muted]); return { ok: true }; }
  };
}

test('creates a durable room only after active membership resolution', async () => {
  const store = makeStore();
  const service = createPersistentSpaceSignalsRoomService({
    admin: makeAdmin(new Map([['alice', 'owner']])), store
  });
  assert.equal((await service.create(user('alice'), conversationId)).ok, true);
  assert.equal((await service.create(user('mallory'), conversationId)).error, 'not_active_group_member');
  assert.equal(store.calls.length, 1);
});

test('resolves current membership before joining, leaving or muting', async () => {
  const store = makeStore();
  const service = createPersistentSpaceSignalsRoomService({
    admin: makeAdmin(new Map([['alice', 'owner'], ['bob', 'member']])), store
  });
  await service.create(user('alice'), conversationId);
  assert.equal((await service.join(user('bob'), 'room-1')).ok, true);
  assert.equal((await service.leave(user('bob'), 'room-1')).ok, true);
  assert.equal((await service.touch(user('bob'), 'room-1')).ok, true);
  assert.equal((await service.setMuted(user('alice'), 'room-1', 'bob', true)).ok, true);
  assert.equal((await service.join(user('mallory'), 'room-1')).error, 'not_active_group_member');
});

test('fails closed for missing rooms and unauthenticated callers', async () => {
  const store = makeStore();
  const service = createPersistentSpaceSignalsRoomService({ admin: makeAdmin(new Map()), store });
  assert.equal((await service.join(null, 'room-1')).error, 'unauthenticated');
  assert.equal((await service.join(user('alice'), 'missing')).error, 'room_not_found');
});


test('resolves group membership before stale-presence recovery lookup', async () => {
  const store = makeStore();
  const service = createPersistentSpaceSignalsRoomService({ admin: makeAdmin(new Map([['alice', 'owner']])), store });
  assert.equal((await service.findActive(user('alice'), conversationId)).ok, true);
  assert.deepEqual(store.calls[0], ['findActive', 'alice', conversationId]);
  assert.equal((await service.findActive(user('mallory'), conversationId)).error, 'not_active_group_member');
  assert.equal(store.calls.length, 1);
});
