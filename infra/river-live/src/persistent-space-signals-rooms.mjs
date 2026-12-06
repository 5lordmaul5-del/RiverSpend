import { resolveSpaceSignalsPrincipal } from './space-signals-auth.mjs';
export function createPersistentSpaceSignalsRoomService({ admin, store }) {
  if (!admin || !store) throw new TypeError('admin_and_persistent_store_required');
  async function resolve(user, conversationId) { return resolveSpaceSignalsPrincipal({ admin, user, conversationId }); }
  async function resolveForRoom(user, roomId) {
    if (!user?.id) return { ok: false, error: 'unauthenticated' };
    const room = await store.get(roomId);
    if (!room) return { ok: false, error: 'room_not_found' };
    const principal = await resolve(user, room.conversationId);
    return principal.ok ? { ok: true, principal: principal.principal } : principal;
  }
  return Object.freeze({
    async findActive(user, conversationId) {
      const resolved = await resolve(user, conversationId);
      if (!resolved.ok) return resolved;
      return store.findActive(resolved.principal, conversationId);
    },
    async create(user, conversationId) {
      const resolved = await resolve(user, conversationId);
      if (!resolved.ok) return resolved;
      return store.create(resolved.principal, { conversationId });
    },
    async join(user, roomId) {
      const resolved = await resolveForRoom(user, roomId);
      if (!resolved.ok) return resolved;
      return store.join(resolved.principal, roomId);
    },
    async touch(user, roomId) {
      const resolved = await resolveForRoom(user, roomId);
      if (!resolved.ok) return resolved;
      return store.touch(resolved.principal, roomId);
    },
    async leave(user, roomId) {
      const resolved = await resolveForRoom(user, roomId);
      if (!resolved.ok) return resolved;
      return store.leave(resolved.principal, roomId);
    },
    async setMuted(user, roomId, targetUserId, muted) {
      const resolved = await resolveForRoom(user, roomId);
      if (!resolved.ok) return resolved;
      return store.setMuted(resolved.principal, roomId, targetUserId, muted);
    },
    async get(user, roomId) {
      const resolved = await resolveForRoom(user, roomId);
      if (!resolved.ok) return resolved;
      const room = await store.get(roomId);
      return room ? { ok: true, room } : { ok: false, error: 'room_not_found' };
    }
  });
}
