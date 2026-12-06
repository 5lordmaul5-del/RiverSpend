import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomRegistry } from '../src/rooms.mjs';

const principal = (userId) => ({ authenticated: true, userId });

test('creates a room with the authenticated creator as owner', () => {
  const rooms = createRoomRegistry({ idFactory: () => 'room_1' });
  const result = rooms.create(principal('alice'), { conversationId: 'group_1' });
  assert.equal(result.ok, true);
  assert.equal(result.room.participants[0].userId, 'alice');
  assert.equal(result.room.participants[0].role, 'owner');
});

test('rejects missing trusted identity and invalid conversation ids', () => {
  const rooms = createRoomRegistry();
  assert.equal(rooms.create({ userId: 'spoofed' }, { conversationId: 'group_1' }).error, 'unauthenticated');
  assert.equal(rooms.create(principal('alice'), { conversationId: '../private' }).error, 'invalid_conversation_id');
});

test('joins idempotently and enforces room capacity', () => {
  const rooms = createRoomRegistry({ maxParticipants: 2, idFactory: () => 'room_1' });
  const room = rooms.create(principal('alice'), { conversationId: 'group_1' }).room;
  assert.equal(rooms.join(principal('bob'), room.roomId).ok, true);
  assert.equal(rooms.join(principal('bob'), room.roomId).room.participants.length, 2);
  assert.equal(rooms.join(principal('carol'), room.roomId).error, 'room_full');
});

test('only owner or admin can mute a lower-privilege participant', () => {
  const rooms = createRoomRegistry({ idFactory: () => 'room_1' });
  const roomId = rooms.create(principal('alice'), { conversationId: 'group_1' }).room.roomId;
  rooms.join(principal('bob'), roomId);
  assert.equal(rooms.setMuted(principal('bob'), roomId, 'alice', true).error, 'forbidden');
  assert.equal(rooms.setMuted(principal('alice'), roomId, 'bob', true).ok, true);
  assert.equal(rooms.get(roomId).participants.find((p) => p.userId === 'bob').muted, true);
});

test('leaving removes members and owner departure closes the room', () => {
  const rooms = createRoomRegistry({ idFactory: () => 'room_1' });
  const roomId = rooms.create(principal('alice'), { conversationId: 'group_1' }).room.roomId;
  rooms.join(principal('bob'), roomId);
  assert.equal(rooms.leave(principal('bob'), roomId).closed, false);
  assert.equal(rooms.leave(principal('alice'), roomId).closed, true);
  assert.equal(rooms.get(roomId), null);
});

test('returns copies rather than exposing mutable registry state', () => {
  const rooms = createRoomRegistry({ idFactory: () => 'room_1' });
  const room = rooms.create(principal('alice'), { conversationId: 'group_1' }).room;
  room.participants[0].role = 'admin';
  assert.equal(rooms.get(room.roomId).participants[0].role, 'owner');
});
