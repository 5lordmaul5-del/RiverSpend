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
    if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return res.status(400).json({ error: 'Gruppo non valido.' });
    const { data: conversation, error: conversationError } = await admin.from('rs_chat_conversations')
      .select('id,conversation_type,group_name').eq('id', conversationId).eq('conversation_type', 'group').maybeSingle();
    if (conversationError || !conversation) return res.status(404).json({ error: 'Gruppo non trovato.' });
    const { data: membership, error: membershipError } = await admin.from('rs_chat_conversation_members')
      .select('conversation_id,member_role').eq('conversation_id', conversationId).eq('user_id', user.id).is('left_at', null).maybeSingle();
    if (membershipError || !membership) return res.status(403).json({ error: 'Solo i membri attivi del gruppo possono entrare nel meeting.' });
    const now = Math.floor(Date.now() / 1000);
    const roomName = 'signals-group-' + conversationId;
    const claims = {
      iss: apiKey, sub: user.id,
      name: String(user.user_metadata?.display_name || user.email || 'Membro SpaceSignals').slice(0, 80),
      nbf: now - 5, iat: now, exp: now + 3600,
      video: { roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: true }
    };
    return res.status(200).json({
      token: makeToken(apiKey, apiSecret, claims), serverUrl, roomName,
      title: conversation.group_name || 'Meeting SpaceSignals',
      canModerate: ['owner', 'admin'].includes(membership.member_role)
    });
  } catch (error) {
    console.error('SpaceSignals group meeting token:', error?.message || error);
    return res.status(503).json({ error: 'Non riesco a preparare il meeting.' });
  }
}
