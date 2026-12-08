export const RIVERLIVE_PROTOCOL_VERSION = 1;
export const RIVERLIVE_MAX_MESSAGE_BYTES = 16 * 1024;

const ACTIONS = new Set([
  'room.create',
  'room.join',
  'room.leave',
  'transport.create',
  'track.produce',
  'track.consume',
  'moderation.mute'
]);

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyKeys(value, allowed) {
  return Object.keys(value).every((key) => allowed.has(key));
}

/**
 * Validates the versioned JSON envelope used by RiverLive signaling.
 * Authentication and authorization must still be performed by the server.
 */
export function validateSignalMessage(input) {
  if (!isPlainObject(input)) return { ok: false, error: 'invalid_envelope' };

  const allowed = new Set(['version', 'requestId', 'action', 'roomId', 'participantId', 'payload']);
  if (!hasOnlyKeys(input, allowed)) return { ok: false, error: 'unknown_field' };
  if (input.version !== RIVERLIVE_PROTOCOL_VERSION) return { ok: false, error: 'unsupported_version' };
  if (typeof input.requestId !== 'string' || !ID_PATTERN.test(input.requestId)) {
    return { ok: false, error: 'invalid_request_id' };
  }
  if (typeof input.action !== 'string' || !ACTIONS.has(input.action)) {
    return { ok: false, error: 'unsupported_action' };
  }
  if (input.roomId !== undefined && (typeof input.roomId !== 'string' || !ID_PATTERN.test(input.roomId))) {
    return { ok: false, error: 'invalid_room_id' };
  }
  if (input.participantId !== undefined &&
      (typeof input.participantId !== 'string' || !ID_PATTERN.test(input.participantId))) {
    return { ok: false, error: 'invalid_participant_id' };
  }
  if (input.payload !== undefined && !isPlainObject(input.payload)) {
    return { ok: false, error: 'invalid_payload' };
  }

  const needsRoom = !['room.create'].includes(input.action);
  if (needsRoom && !input.roomId) return { ok: false, error: 'room_id_required' };

  return { ok: true, value: input };
}

export function parseSignalMessage(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'message_must_be_text' };
  if (Buffer.byteLength(raw, 'utf8') > RIVERLIVE_MAX_MESSAGE_BYTES) {
    return { ok: false, error: 'message_too_large' };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  return validateSignalMessage(parsed);
}
