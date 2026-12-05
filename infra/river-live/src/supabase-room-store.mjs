const RPC = Object.freeze({ create: 'riverlive_create_room', join: 'riverlive_join_room', leave: 'riverlive_leave_room', mute: 'riverlive_set_muted', touch: 'riverlive_touch_participant', get: 'riverlive_get_room' });
function normalizeRoom(data) {
  if (!data) return null;
  return { roomId: data.roomId, conversationId: data.conversationId, createdAt: data.createdAt, status: data.status, participants: Array.isArray(data.participants) ? data.participants.map((p) => ({ ...p })) : [] };
}
export function createSupabaseRoomStore({ admin, maxParticipants = 32 }) {
  if (!admin || typeof admin.rpc !== 'function') throw new TypeError('server_admin_client_required');
  if (!Number.isInteger(maxParticipants) || maxParticipants < 2 || maxParticipants > 500) throw new TypeError('invalid_max_participants');
  async function call(name, args) {
    const { data, error } = await admin.rpc(name, args);
    if (error) {
      const message = String(error.message || '');
      const known = ['group_not_found','not_active_group_member','room_not_found','room_full','not_a_participant','forbidden','invalid_capacity','invalid_arguments','invalid_muted_value'];
      const code = known.find((candidate) => message.includes(candidate));
      return { ok: false, error: code || 'persistence_unavailable' };
    }
    return { ok: true, data };
  }
  return Object.freeze({
    async findActive(conversationId) {
      if (typeof admin.from !== 'function') return { ok: false, error: 'persistence_unavailable' };
      const { data: row, error } = await admin.from('riverlive_rooms').select('id,conversation_id,created_at,status').eq('conversation_id', conversationId).eq('status', 'active').order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error) return { ok: false, error: 'persistence_unavailable' };
      if (!row) return { ok: true, room: null };
      const { data: participants, error: participantError } = await admin.from('riverlive_room_participants').select('user_id,member_role,muted').eq('room_id', row.id).is('left_at', null);
      if (participantError) return { ok: false, error: 'persistence_unavailable' };
      return { ok: true, room: normalizeRoom({ roomId: row.id, conversationId: row.conversation_id, createdAt: row.created_at, status: row.status, participants: (participants || []).map((p) => ({ userId: p.user_id, role: p.member_role, muted: p.muted })) }) };
    },
    async create(principal, { conversationId } = {}) {
      if (!principal?.authenticated || !principal.userId) return { ok: false, error: 'unauthenticated' };
      const result = await call(RPC.create, { p_conversation_id: conversationId, p_user_id: principal.userId });
      return result.ok ? { ok: true, room: normalizeRoom(result.data) } : result;
    },
    async join(principal, roomId) {
      if (!principal?.authenticated || !principal.userId) return { ok: false, error: 'unauthenticated' };
      const result = await call(RPC.join, { p_room_id: roomId, p_user_id: principal.userId, p_max_participants: maxParticipants });
      return result.ok ? { ok: true, room: normalizeRoom(result.data) } : result;
    },
    async touch(principal, roomId) {
      if (!principal?.authenticated || !principal.userId) return { ok: false, error: 'unauthenticated' };
      const result = await call(RPC.touch, { p_room_id: roomId, p_user_id: principal.userId });
      return result.ok ? { ok: true, room: normalizeRoom(result.data) } : result;
    },
    async leave(principal, roomId) {
      if (!principal?.authenticated || !principal.userId) return { ok: false, error: 'unauthenticated' };
      const result = await call(RPC.leave, { p_room_id: roomId, p_user_id: principal.userId });
      return result.ok ? { ok: true, ...result.data, room: normalizeRoom(result.data?.room) } : result;
    },
    async setMuted(principal, roomId, targetUserId, muted) {
      if (!principal?.authenticated || !principal.userId) return { ok: false, error: 'unauthenticated' };
      const result = await call(RPC.mute, { p_room_id: roomId, p_actor_id: principal.userId, p_target_id: targetUserId, p_muted: muted });
      return result.ok ? { ok: true, room: normalizeRoom(result.data) } : result;
    },
    async get(roomId) {
      const result = await call(RPC.get, { p_room_id: roomId });
      return result.ok ? normalizeRoom(result.data) : null;
    }
  });
}
