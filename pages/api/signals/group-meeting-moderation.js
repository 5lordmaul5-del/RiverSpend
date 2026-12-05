import { createHmac } from 'node:crypto';
import { createSignalsAdminClient, getSignalsUser } from '../../../lib/signals-lifetime-paypal';

function b64url(value) {
  return Buffer.from(value).toString('base64').replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_');
}
function makeToken(apiKey, apiSecret, claims) {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify(claims));
  const signature = createHmac('sha256', apiSecret).update(header + '.' + payload).digest('base64')
    .replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_');
  return header + '.' + payload + '.' + signature;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const serverUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL || process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !serverUrl) return res.status(503).json({ error: 'RiverMeet non è ancora configurato sul server.' });
    const admin = createSignalsAdminClient();
    const { user, error } = await getSignalsUser(admin, req);
    if (error || !user) return res.status(401).json({ error: error || 'Sessione non valida.' });
    const conversationId = String(req.body?.conversationId || '');
    const participantIdentity = String(req.body?.participantIdentity || '');
    if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !participantIdentity || participantIdentity.length > 128) {
      return res.status(400).json({ error: 'Richiesta di moderazione non valida.' });
    }
    if (participantIdentity === user.id) return res.status(400).json({ error: 'Non puoi rimuovere te stesso con questo comando.' });
    const { data: membership, error: membershipError } = await admin.from('rs_chat_conversation_members')
      .select('member_role').eq('conversation_id', conversationId).eq('user_id', user.id).is('left_at', null).maybeSingle();
    if (membershipError || !membership) return res.status(403).json({ error: 'Non sei un membro attivo di questo gruppo.' });
    if (!['owner', 'admin'].includes(membership.member_role)) return res.status(403).json({ error: 'Solo organizzatore e amministratori possono moderare il meeting.' });
    const { data: conversation, error: conversationError } = await admin.from('rs_chat_conversations')
      .select('id,conversation_type').eq('id', conversationId).eq('conversation_type', 'group').maybeSingle();
    if (conversationError || !conversation) return res.status(404).json({ error: 'Gruppo non trovato.' });

    const now = Math.floor(Date.now() / 1000);
    const roomName = 'signals-group-' + conversationId;
    const adminToken = makeToken(apiKey, apiSecret, {
      iss: apiKey, sub: user.id, nbf: now - 5, iat: now, exp: now + 300,
      video: { roomAdmin: true, room: roomName }
    });
    let baseUrl;
    try {
      const parsed = new URL(serverUrl);
      parsed.protocol = parsed.protocol === 'wss:' ? 'https:' : parsed.protocol === 'ws:' ? 'http:' : parsed.protocol;
      baseUrl = parsed.origin;
      if (!['https:', 'http:'].includes(new URL(baseUrl).protocol)) throw new Error('protocol');
    } catch {
      return res.status(503).json({ error: 'Indirizzo LiveKit non valido.' });
    }
    const livekitResponse = await fetch(baseUrl + '/twirp/livekit.RoomService/RemoveParticipant', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: roomName, identity: participantIdentity })
    });
    if (!livekitResponse.ok) {
      const detail = await livekitResponse.text().catch(() => '');
      console.error('RiverMeet moderation failed:', livekitResponse.status, detail.slice(0, 300));
      return res.status(502).json({ error: 'LiveKit non ha confermato la rimozione. Riprova.' });
    }
    return res.status(200).json({ ok: true, removedIdentity: participantIdentity });
  } catch (error) {
    console.error('RiverMeet moderation:', error?.message || error);
    return res.status(503).json({ error: 'Non riesco a completare la moderazione del meeting.' });
  }
}
