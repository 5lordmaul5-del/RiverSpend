import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomRegistry } from '../src/rooms.mjs';
import { createSpaceSignalsRoomService } from '../src/space-signals-rooms.mjs';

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
          if (table === 'rs_chat_conversations') {
            return { data: { id: conversationId, conversation_type: 'group' }, error: null };
          }
          if (table === 'rs_chat_conversation_members') {
            const id = filters.find(([kind, key]) => kind === 'eq' && key === 'user_id')?.[2];
            return { data: members.has(id) ? { conversation_id: conversationId, member_role: members.get(id) } : null, error: null };
          }
          throw new Error('unexpected_table');
        }
      };
      return query;
    }
  };
}

function setup(members) {
  const registry = createRoomRegistry({ idFactory: () => 'room_1' });
  const service = createSpaceSignalsRoomService({ admin: makeAdmin(members), registry });
  return { registry, service };
}

test('creates rooms only for authenticated active group members', async () => {
  const { service } = setup(new Map([['alice', 'owner']]));
  assert.equal((await service.create(user('alice'), conversationId)).ok, true);
  assert.equal((await service.create(user('outsider'), conversationId)).error, 'not_active_group_member');
  assert.equal((await service.create(null, conversationId)).error, 'unauthenticated');
});

test('requires active membership before joining an existing room', async () => {
  const { service } = setup(new Map([['alice', 'owner'], ['bob', 'member']]));
  const room = await service.create(user('alice'), conversationId);
  assert.equal((await service.join(user('bob'), room.room.roomId)).ok, true);
  assert.equal((await service.join(user('mallory'), room.room.roomId)).error, 'not_active_group_member');
});

test('requires active membership before leaving or moderating', async () => {
  const { service } = setup(new Map([['alice', 'owner'], ['bob', 'member']]));
  const room = await service.create(user('alice'), conversationId);
  await service.join(user('bob'), room.room.roomId);
  assert.equal((await service.setMuted(user('bob'), room.room.roomId, 'alice', true)).error, 'forbidden');
  assert.equal((await service.setMuted(user('alice'), room.room.roomId, 'bob', true)).ok, true);
  assert.equal((await service.leave(user('bob'), room.room.roomId)).ok, true);
});

test('returns not found for unknown rooms without creating a room', async () => {
  const { service } = setup(new Map([['alice', 'owner']]));
  assert.equal((await service.join(user('alice'), 'missing')).error, 'room_not_found');
  assert.equal(service.get('missing'), null);
});
