const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function send(res, status, payload) { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(payload)); }
async function readJson(req, maxBytes) {
  let raw = '';
  for await (const chunk of req) { raw += chunk.toString('utf8'); if (Buffer.byteLength(raw, 'utf8') > maxBytes) { const e = new Error('payload_too_large'); e.status = 413; throw e; } }
  if (!raw) return {};
  try { const value = JSON.parse(raw); if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(); return value; }
  catch { const e = new Error('invalid_json'); e.status = 400; throw e; }
}
function statusFor(error) {
  if (error === 'unauthenticated') return 401;
  if (['not_active_group_member','forbidden'].includes(error)) return 403;
  if (['group_not_found','room_not_found','not_a_participant'].includes(error)) return 404;
  if (error === 'room_full') return 409;
  if (['invalid_conversation_id','invalid_arguments','invalid_muted_value','invalid_grace_period'].includes(error)) return 400;
  return 503;
}
export function createRiverLiveRoomsHandler({ authenticate, rooms, maxBodyBytes = 16_384 }) {
  if (typeof authenticate !== 'function' || !rooms) throw new TypeError('auth_and_room_service_required');
  if (!Number.isInteger(maxBodyBytes) || maxBodyBytes < 1_024 || maxBodyBytes > 65_536) throw new TypeError('invalid_max_body_bytes');
  return async function handleRiverLiveRooms(req, res) {
    try {
      const user = await authenticate(req);
      if (!user?.id) return send(res, 401, { error: 'unauthenticated' });
      const url = new URL(req.url || '/', 'http://river-live.local');
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts[0] !== 'rooms') return send(res, 404, { error: 'not_found' });
      let result;
      if (req.method === 'GET' && parts.length === 1 && url.searchParams.has('conversationId')) {
        const conversationId = url.searchParams.get('conversationId');
        if (!UUID_PATTERN.test(conversationId || '')) return send(res, 400, { error: 'invalid_conversation_id' });
        result = await rooms.findActive(user, conversationId);
      } else if (req.method === 'POST' && parts.length === 1) {
        const body = await readJson(req, maxBodyBytes);
        if (typeof body.conversationId !== 'string' || !UUID_PATTERN.test(body.conversationId)) return send(res, 400, { error: 'invalid_conversation_id' });
        result = await rooms.create(user, body.conversationId);
      } else if (parts.length === 2 && UUID_PATTERN.test(parts[1]) && req.method === 'GET') result = await rooms.get(user, parts[1]);
      else if (parts.length === 3 && UUID_PATTERN.test(parts[1]) && req.method === 'POST') {
        const roomId = parts[1];
        if (parts[2] === 'join') result = await rooms.join(user, roomId);
        else if (parts[2] === 'heartbeat') result = await rooms.touch(user, roomId);
        else if (parts[2] === 'leave') result = await rooms.leave(user, roomId);
        else if (parts[2] === 'mute') {
          const body = await readJson(req, maxBodyBytes);
          if (typeof body.targetUserId !== 'string' || !body.targetUserId || typeof body.muted !== 'boolean') return send(res, 400, { error: 'invalid_mute_request' });
          result = await rooms.setMuted(user, roomId, body.targetUserId, body.muted);
        } else return send(res, 404, { error: 'not_found' });
      } else return send(res, 404, { error: 'not_found' });
      if (!result?.ok) return send(res, statusFor(result?.error), { error: result?.error || 'persistence_unavailable' });
      return send(res, 200, result);
    } catch (error) {
      return send(res, Number.isInteger(error?.status) ? error.status : 503, { error: ['invalid_json','payload_too_large'].includes(error?.message) ? error.message : 'persistence_unavailable' });
    }
  };
}
