const RPC = Object.freeze({ findActive: 'riverlive_find_active_room', create: 'riverlive_create_room', join: 'riverlive_join_room', leave: 'riverlive_leave_room', mute: 'riverlive_set_muted', touch: 'riverlive_touch_participant', get: 'riverlive_get_room' });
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
      const known = ['group_not_found','not_active_group_member','room_not_found','room_full','not_a_participant','forbidden','invalid_capacity','invalid_arguments','invalid_muted_value','invalid_grace_period'];
      const code = known.find((candidate) => message.includes(candidate));
      return { ok: false, error: code || 'persistence_unavailable' };
    }
    return { ok: true, data };
  }
  return Object.freeze({
    async findActive(principal, conversationId, { graceSeconds = 90 } = {}) {
      if (!principal?.authenticated || !principal.userId) return { ok: false, error: 'unauthenticated' };
      if (!Number.isInteger(graceSeconds) || graceSeconds < 60 || graceSeconds > 600) return { ok: false, error: 'invalid_grace_period' };
      const result = await call(RPC.findActive, { p_conversation_id: conversationId, p_user_id: principal.userId, p_grace_seconds: graceSeconds });
      return result.ok ? { ok: true, room: normalizeRoom(result.data) } : result;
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
