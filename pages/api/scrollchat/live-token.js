import { createHmac } from 'node:crypto';
import { createSignalsAdminClient, getSignalsUser } from '../../../lib/signals-lifetime-paypal';

function b64url(value) { return Buffer.from(value).toString('base64').replace(/=/g, '').split('+').join('-').split('/').join('_'); }
function makeLiveKitToken(apiKey, apiSecret, claims) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const signature = createHmac('sha256', apiSecret).update(head + '.' + body).digest('base64').replace(/=/g, '').split('+').join('-').split('/').join('_');
  return head + '.' + body + '.' + signature;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL || process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !livekitUrl) return res.status(503).json({ error: 'Motore Live non configurato: mancano URL o credenziali LiveKit.' });
    const admin = createSignalsAdminClient();
    const { user, error } = await getSignalsUser(admin, req);
    if (error || !user) return res.status(401).json({ error: error || 'Sessione non valida.' });
    const roomId = String(req.body?.roomId || '');
    const role = req.body?.role === 'host' ? 'host' : 'viewer';
    if (!/^[0-9a-f-]{36}$/i.test(roomId)) return res.status(400).json({ error: 'Sala non valida.' });
    const { data: room, error: roomError } = await admin.from('rs_scrollchat_live_rooms')
      .select('id,host_id,title,status').eq('id', roomId).maybeSingle();
    if (roomError || !room || room.status === 'closed') return res.status(404).json({ error: 'Sala non disponibile.' });
    if (role === 'host' && room.host_id !== user.id) return res.status(403).json({ error: 'Solo il creatore può trasmettere.' });
    const now = Math.floor(Date.now() / 1000);
    const identity = user.id;
    const claims = {
      iss: apiKey, sub: identity, name: String(user.user_metadata?.display_name || user.email || 'Membro ScrollChat').slice(0, 80),
      nbf: now - 5, iat: now, exp: now + 3600,
      video: { roomJoin: true, room: 'scrollchat-' + room.id, canPublish: role === 'host', canSubscribe: true, canPublishData: role === 'host' }
    };
    const token = makeLiveKitToken(apiKey, apiSecret, claims);
    if (role === 'host') {
      const { error: lifecycleError } = await admin.from('rs_scrollchat_live_rooms').update({ status: 'live' }).eq('id', room.id).eq('host_id', user.id);
      if (lifecycleError) return res.status(503).json({ error: 'Non riesco ad attivare lo stato della diretta.' });
    }
    return res.status(200).json({ token, serverUrl: livekitUrl, roomName: 'scrollchat-' + room.id, role, title: room.title });
  } catch (error) {
    console.error('ScrollChat Live token:', error?.message || error);
    return res.status(503).json({ error: 'Impossibile preparare la connessione Live.' });
  }
}
