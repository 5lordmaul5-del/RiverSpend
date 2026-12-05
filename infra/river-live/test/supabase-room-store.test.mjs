import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseRoomStore } from '../src/supabase-room-store.mjs';

function mockAdmin({ data = null, error = null } = {}) {
  const calls = [];
  return {
    calls,
    async rpc(name, args) {
      calls.push({ name, args });
      return { data, error };
    }
  };
}

const owner = { authenticated: true, userId: 'user-1', role: 'owner' };

test('persists room creation through the server-side RPC contract', async () => {
  const admin = mockAdmin({ data: {
    roomId: 'room-1', conversationId: 'group-1', status: 'active',
    participants: [{ userId: 'user-1', role: 'owner', muted: false }]
  } });
  const store = createSupabaseRoomStore({ admin });
  const result = await store.create(owner, { conversationId: 'group-1' });
  assert.equal(result.ok, true);
  assert.equal(result.room.roomId, 'room-1');
  assert.equal(admin.calls[0].name, 'riverlive_create_room');
  assert.equal(admin.calls[0].args.p_user_id, 'user-1');
});

test('rejects unauthenticated operations before calling Supabase', async () => {
  const admin = mockAdmin();
  const store = createSupabaseRoomStore({ admin });
  assert.equal((await store.create(null, { conversationId: 'group-1' })).error, 'unauthenticated');
  assert.equal(admin.calls.length, 0);
});

test('maps database errors to stable non-sensitive error codes', async () => {
  const admin = mockAdmin({ error: { message: 'not_active_group_member: denied' } });
  const store = createSupabaseRoomStore({ admin });
  assert.equal((await store.join(owner, 'room-1')).error, 'not_active_group_member');

  const broken = createSupabaseRoomStore({ admin: mockAdmin({ error: { message: 'database connection failed' } }) });
  assert.equal((await broken.join(owner, 'room-1')).error, 'persistence_unavailable');
});

test('uses bounded participant capacity for atomic join RPC', async () => {
  const admin = mockAdmin({ data: { roomId: 'room-1', participants: [] } });
  const store = createSupabaseRoomStore({ admin, maxParticipants: 12 });
  await store.join(owner, 'room-1');
  assert.equal(admin.calls[0].args.p_max_participants, 12);
});

test('rejects unsafe capacity configuration', () => {
  assert.throws(() => createSupabaseRoomStore({ admin: mockAdmin(), maxParticipants: 1 }), /invalid_max_participants/);
});

test('maps leave and moderation to dedicated RPC operations', async () => {
  const admin = mockAdmin({ data: { closed: false, room: { roomId: 'room-1', participants: [] } } });
  const store = createSupabaseRoomStore({ admin });
  assert.equal((await store.leave(owner, 'room-1')).ok, true);
  assert.equal(admin.calls[0].name, 'riverlive_leave_room');

  const admin2 = mockAdmin({ data: { roomId: 'room-1', participants: [] } });
  const store2 = createSupabaseRoomStore({ admin: admin2 });
  assert.equal((await store2.setMuted(owner, 'room-1', 'user-2', true)).ok, true);
  assert.equal(admin2.calls[0].name, 'riverlive_set_muted');
});

import { readFile as readSqlFile } from 'node:fs/promises';

test('review-only SQL contract enables RLS and limits RPC execution to service_role', async () => {
  const sql = await readSqlFile(new URL('../sql/room-persistence-contract.sql', import.meta.url), 'utf8');
  assert.match(sql, /alter table public\.riverlive_rooms enable row level security/i);
  assert.match(sql, /alter table public\.riverlive_room_participants enable row level security/i);
  assert.match(sql, /security invoker/);
  assert.doesNotMatch(sql, /security definer/i);
  assert.match(sql, /revoke all on function public\.riverlive_create_room[\s\S]*from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.riverlive_create_room[\s\S]*to service_role/i);
});

test('review-only SQL contract prevents duplicate active rooms and preserves room ownership', async () => {
  const sql = await readSqlFile(new URL('../sql/room-persistence-contract.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes('create unique index if not exists riverlive_rooms_one_active_per_conversation_uidx'));
  assert.ok(sql.includes('on public.riverlive_rooms (conversation_id)'));
  assert.ok(sql.includes("where status = 'active'"));
  assert.ok(sql.includes("on conflict (conversation_id) where status = 'active' do nothing"));
  assert.ok(sql.includes('return public.riverlive_join_room(v_room.id, p_user_id, 32)'));
  assert.ok(sql.includes("member_role = case when public.riverlive_room_participants.member_role = 'owner' then 'owner'"));
});

test('records authenticated participant heartbeats through a dedicated RPC', async () => {
  const admin = mockAdmin({ data: { roomId: 'room-1', participants: [] } });
  const store = createSupabaseRoomStore({ admin });
  assert.equal((await store.touch(owner, 'room-1')).ok, true);
  assert.equal(admin.calls[0].name, 'riverlive_touch_participant');
  assert.equal(admin.calls[0].args.p_user_id, 'user-1');
});

test('review-only SQL contract defines heartbeat storage and restricts heartbeat RPC', async () => {
  const sql = await readSqlFile(new URL('../sql/room-persistence-contract.sql', import.meta.url), 'utf8');
  assert.match(sql, /last_seen_at timestamptz not null default now\(\)/i);
  assert.match(sql, /create or replace function public\.riverlive_touch_participant/i);
  assert.match(sql, /grant execute on function public\.riverlive_touch_participant\(uuid, uuid\) to service_role/i);
});


test('finds active rooms through authenticated stale-presence recovery RPC', async () => {
  const admin = mockAdmin({ data: { roomId: 'room-1', conversationId: 'group-1', status: 'active', participants: [{ userId: 'user-2', role: 'member', muted: false }] } });
  const store = createSupabaseRoomStore({ admin });
  const result = await store.findActive(owner, 'group-1');
  assert.equal(result.ok, true);
  assert.equal(result.room.roomId, 'room-1');
  assert.equal(admin.calls[0].name, 'riverlive_find_active_room');
  assert.equal(admin.calls[0].args.p_user_id, 'user-1');
  assert.equal(admin.calls[0].args.p_grace_seconds, 90);
});

test('bounds presence grace period and rejects unauthenticated room lookups', async () => {
  const admin = mockAdmin();
  const store = createSupabaseRoomStore({ admin });
  assert.equal((await store.findActive(null, 'group-1')).error, 'unauthenticated');
  assert.equal((await store.findActive(owner, 'group-1', { graceSeconds: 30 })).error, 'invalid_grace_period');
  assert.equal(admin.calls.length, 0);
});

test('review-only SQL contract expires stale participants and closes only empty rooms', async () => {
  const sql = await readSqlFile(new URL('../sql/room-persistence-contract.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes('create or replace function public.riverlive_find_active_room'));
  assert.ok(sql.includes('last_seen_at < now() - make_interval(secs => p_grace_seconds)'));
  assert.ok(sql.includes("set status = 'closed', updated_at = now()"));
  assert.ok(sql.includes('grant execute on function public.riverlive_find_active_room(uuid, uuid, integer) to service_role'));
});


test('serializes heartbeat renewal against stale-room cleanup with a room-row lock', async () => {
  const sql = await readSqlFile(new URL('../sql/room-persistence-contract.sql', import.meta.url), 'utf8');
  const start = sql.indexOf('create or replace function public.riverlive_touch_participant');
  const end = sql.indexOf('create or replace function public.riverlive_set_muted', start);
  const touch = sql.slice(start, end);
  assert.ok(touch.includes('from public.riverlive_rooms'));
  assert.ok(touch.includes("where id = p_room_id and status = 'active'"));
  assert.ok(touch.includes('for update'));
  assert.ok(touch.indexOf('for update') < touch.indexOf('update public.riverlive_room_participants'));
});


test('room lifecycle contract permits the owner to recover while the room is active', async () => {
  const sql = await readSqlFile(new URL('../sql/room-persistence-contract.sql', import.meta.url), 'utf8');
  const joinStart = sql.indexOf('create or replace function public.riverlive_join_room');
  const joinEnd = sql.indexOf('create or replace function public.riverlive_leave_room', joinStart);
  const join = sql.slice(joinStart, joinEnd);
  assert.ok(join.includes("member_role = case when public.riverlive_room_participants.member_role = 'owner' then 'owner' else excluded.member_role end"));
  assert.ok(join.includes('last_seen_at = now()'));
  assert.ok(join.includes('left_at = null'));
});

test('room lifecycle contract closes an empty recovered room and permits a fresh active room', async () => {
  const sql = await readSqlFile(new URL('../sql/room-persistence-contract.sql', import.meta.url), 'utf8');
  const cleanupStart = sql.indexOf('create or replace function public.riverlive_find_active_room');
  const cleanupEnd = sql.indexOf('$riverlive_presence$;', cleanupStart);
  const cleanup = sql.slice(cleanupStart, cleanupEnd);
  const createStart = sql.indexOf('create or replace function public.riverlive_create_room');
  const createEnd = sql.indexOf('create or replace function public.riverlive_join_room', createStart);
  const create = sql.slice(createStart, createEnd);
  assert.ok(cleanup.includes("set status = 'closed', updated_at = now()"));
  assert.ok(cleanup.includes('where room_id = v_room.id and left_at is null'));
  assert.ok(create.includes('insert into public.riverlive_rooms (conversation_id, created_by)'));
  assert.ok(create.includes("on conflict (conversation_id) where status = 'active' do nothing"));
});
