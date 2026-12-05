import { resolveSpaceSignalsPrincipal } from './space-signals-auth.mjs';

/**
 * Application layer joining trusted SpaceSignals membership with the
 * process-local room registry. The registry remains ephemeral until a
 * persistent store and multi-instance coordination are implemented.
 */
export function createSpaceSignalsRoomService({ admin, registry }) {
  if (!admin || !registry) throw new TypeError('admin_and_registry_required');

  async function principalFor(user, conversationId) {
    return resolveSpaceSignalsPrincipal({ admin, user, conversationId });
  }

  return Object.freeze({
    async create(user, conversationId) {
      const resolved = await principalFor(user, conversationId);
      if (!resolved.ok) return resolved;
      return registry.create(resolved.principal, { conversationId });
    },

    async join(user, roomId) {
      if (!user?.id) return { ok: false, error: 'unauthenticated' };
      const room = registry.get(roomId);
      if (!room) return { ok: false, error: 'room_not_found' };

      const resolved = await principalFor(user, room.conversationId);
      if (!resolved.ok) return resolved;
      return registry.join(resolved.principal, roomId);
    },

    async leave(user, roomId) {
      if (!user?.id) return { ok: false, error: 'unauthenticated' };
      const room = registry.get(roomId);
      if (!room) return { ok: false, error: 'room_not_found' };

      const resolved = await principalFor(user, room.conversationId);
      if (!resolved.ok) return resolved;
      return registry.leave(resolved.principal, roomId);
    },

    async setMuted(user, roomId, targetUserId, muted) {
      if (!user?.id) return { ok: false, error: 'unauthenticated' };
      const room = registry.get(roomId);
      if (!room) return { ok: false, error: 'room_not_found' };

      const resolved = await principalFor(user, room.conversationId);
      if (!resolved.ok) return resolved;
      return registry.setMuted(resolved.principal, roomId, targetUserId, muted);
    },

    get(roomId) {
      return registry.get(roomId);
    }
  });
}
