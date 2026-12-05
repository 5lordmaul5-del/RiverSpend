const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIONS = new Set(['transport.create', 'transport.connect', 'track.produce', 'track.consume', 'track.resume', 'participant.close', 'router.capabilities', 'producers.list']);
const FIELDS = {
  'transport.create': new Set(['direction']),
  'transport.connect': new Set(['transportId', 'dtlsParameters']),
  'track.produce': new Set(['transportId', 'kind', 'rtpParameters']),
  'track.consume': new Set(['transportId', 'producerId', 'rtpCapabilities']),
  'track.resume': new Set(['transportId', 'consumerId']),
  'participant.close': new Set([]),
  'router.capabilities': new Set([]),
  'producers.list': new Set([])
};

function send(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(payload));
}
async function readJson(req, maxBytes) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk.toString('utf8');
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      const error = new Error('payload_too_large'); error.status = 413; throw error;
    }
  }
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    const error = new Error('invalid_json'); error.status = 400; throw error;
  }
}
function statusFor(error) {
  if (error === 'unauthenticated') return 401;
  if (['not_active_group_member', 'forbidden'].includes(error)) return 403;
  if (['room_not_found', 'not_a_participant', 'transport_not_found', 'send_transport_not_found', 'recv_transport_not_found', 'producer_not_available', 'consumer_not_found'].includes(error)) return 404;
  if (['invalid_room_id', 'invalid_transport_direction', 'invalid_listen_ips', 'cannot_consume'].includes(error)) return 400;
  return 503;
}

export function createRiverLiveMediaHandler({ authenticate, mediaSessions, maxBodyBytes = 16_384 }) {
  if (typeof authenticate !== 'function' || !mediaSessions) throw new TypeError('auth_and_media_sessions_required');
  if (!Number.isInteger(maxBodyBytes) || maxBodyBytes < 1_024 || maxBodyBytes > 65_536) throw new TypeError('invalid_max_body_bytes');

  return async function handleRiverLiveMedia(req, res) {
    try {
      if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' });
      const user = await authenticate(req);
      if (!user?.id) return send(res, 401, { error: 'unauthenticated' });
      const url = new URL(req.url || '/', 'http://river-live.local');
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length !== 4 || parts[0] !== 'rooms' || !UUID_PATTERN.test(parts[1]) || parts[2] !== 'media' || !ACTIONS.has(parts[3])) {
        return send(res, 404, { error: 'not_found' });
      }
      const roomId = parts[1], action = parts[3];
      const body = await readJson(req, maxBodyBytes);
      if (Object.keys(body).some((key) => !FIELDS[action].has(key))) return send(res, 400, { error: 'unknown_field' });
      let result;
      if (action === 'router.capabilities') result = await mediaSessions.getRtpCapabilities(user, roomId);
      else if (action === 'producers.list') result = await mediaSessions.listProducers(user, roomId);
      else if (action === 'transport.create') result = await mediaSessions.createTransport(user, roomId, body);
      else if (action === 'transport.connect') result = await mediaSessions.connectTransport(user, roomId, body);
      else if (action === 'track.produce') result = await mediaSessions.produce(user, roomId, body);
      else if (action === 'track.consume') result = await mediaSessions.consume(user, roomId, body);
      else if (action === 'track.resume') result = await mediaSessions.resumeConsumer(user, roomId, body);
      else result = await mediaSessions.closeParticipant(user, roomId);
      if (!result?.ok) return send(res, statusFor(result?.error), { error: result?.error || 'media_unavailable' });
      return send(res, 200, result);
    } catch (error) {
      return send(res, Number.isInteger(error?.status) ? error.status : 503,
        { error: ['invalid_json', 'payload_too_large'].includes(error?.message) ? error.message : 'media_unavailable' });
    }
  };
}
