import { randomUUID } from 'node:crypto';

const DEFAULT_MAX_PARTICIPANTS = 32;

function authenticatedUser(principal) {
  return principal?.authenticated === true &&
    typeof principal.userId === 'string' &&
    principal.userId.length > 0 &&
    principal.userId.length <= 128;
}

function resultError(error) {
  return { ok: false, error };
}

/**
 * Process-local room registry. The principal must be created by trusted
 * authentication middleware; never pass client-supplied identity here.
 * This registry is intentionally ephemeral and is not production persistence.
 */
export function createRoomRegistry({ maxParticipants = DEFAULT_MAX_PARTICIPANTS, idFactory = randomUUID } = {}) {
  if (!Number.isInteger(maxParticipants) || maxParticipants < 2 || maxParticipants > 500) {
    throw new TypeError('invalid_max_participants');
  }

  const rooms = new Map();

  function requirePrincipal(principal) {
    return authenticatedUser(principal);
  }

  function getMember(room, userId) {
    return room.participants.get(userId);
  }

  function canModerate(room, principal, targetUserId) {
    const actor = getMember(room, principal.userId);
    const target = getMember(room, targetUserId);
    if (!actor || !target || !['owner', 'admin'].includes(actor.role)) return false;
    if (target.role === 'owner') return false;
    if (actor.role === 'admin' && target.role === 'admin') return false;
    return true;
  }

  return Object.freeze({
    create(principal, { conversationId } = {}) {
      if (!requirePrincipal(principal)) return resultError('unauthenticated');
      if (typeof conversationId !== 'string' || !/^[A-Za-z0-9:_-]{1,128}$/.test(conversationId)) {
        return resultError('invalid_conversation_id');
      }
      const roomId = idFactory();
      const room = {
        roomId,
        conversationId,
        createdAt: new Date().toISOString(),
        participants: new Map([[principal.userId, { userId: principal.userId, role: 'owner', muted: false }]])
      };
      rooms.set(roomId, room);
      return { ok: true, room: snapshot(room) };
    },

    join(principal, roomId) {
      if (!requirePrincipal(principal)) return resultError('unauthenticated');
      const room = rooms.get(roomId);
      if (!room) return resultError('room_not_found');
      if (room.participants.has(principal.userId)) return { ok: true, room: snapshot(room) };
      if (room.participants.size >= maxParticipants) return resultError('room_full');
      room.participants.set(principal.userId, { userId: principal.userId, role: 'member', muted: false });
      return { ok: true, room: snapshot(room) };
    },

    leave(principal, roomId) {
      if (!requirePrincipal(principal)) return resultError('unauthenticated');
      const room = rooms.get(roomId);
      if (!room) return resultError('room_not_found');
      if (!room.participants.has(principal.userId)) return resultError('not_a_participant');
      const member = room.participants.get(principal.userId);
      if (member.role === 'owner') {
        rooms.delete(roomId);
        return { ok: true, closed: true };
      }
      room.participants.delete(principal.userId);
      return { ok: true, closed: false, room: snapshot(room) };
    },

    setMuted(principal, roomId, targetUserId, muted) {
      if (!requirePrincipal(principal)) return resultError('unauthenticated');
      if (typeof muted !== 'boolean') return resultError('invalid_muted_value');
      const room = rooms.get(roomId);
      if (!room) return resultError('room_not_found');
      if (!canModerate(room, principal, targetUserId)) return resultError('forbidden');
      room.participants.get(targetUserId).muted = muted;
      return { ok: true, room: snapshot(room) };
    },

    get(roomId) {
      const room = rooms.get(roomId);
      return room ? snapshot(room) : null;
    }
  });
}

function snapshot(room) {
  return {
    roomId: room.roomId,
    conversationId: room.conversationId,
    createdAt: room.createdAt,
    participants: [...room.participants.values()].map((participant) => ({ ...participant }))
  };
}
