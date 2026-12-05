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
    const mediaType = String(req.body?.mediaType || '');
    if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !/^[0-9a-f-]{36}$/i.test(participantIdentity) || !['audio', 'video'].includes(mediaType)) {
      return res.status(400).json({ error: 'Richiesta di controllo non valida.' });
    }
    if (participantIdentity === user.id) return res.status(400).json({ error: 'Non puoi disattivare il tuo dispositivo da questo comando.' });

    const { data: membership, error: membershipError } = await admin.from('rs_chat_conversation_members')
      .select('member_role').eq('conversation_id', conversationId).eq('user_id', user.id).is('left_at', null).maybeSingle();
    if (membershipError || !membership) return res.status(403).json({ error: 'Non sei un membro attivo di questo gruppo.' });
    if (!['owner', 'admin'].includes(membership.member_role)) return res.status(403).json({ error: 'Solo organizzatore e amministratori possono controllare il meeting.' });

    const { data: targetMembership, error: targetError } = await admin.from('rs_chat_conversation_members')
      .select('member_role').eq('conversation_id', conversationId).eq('user_id', participantIdentity).is('left_at', null).maybeSingle();
    if (targetError || !targetMembership) return res.status(404).json({ error: 'Il partecipante non è più membro attivo del gruppo.' });

    const { data: conversation, error: conversationError } = await admin.from('rs_chat_conversations')
      .select('id').eq('id', conversationId).eq('conversation_type', 'group').maybeSingle();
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

    const headers = { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json' };
    const participantsResponse = await fetch(baseUrl + '/twirp/livekit.RoomService/ListParticipants', {
      method: 'POST', headers, body: JSON.stringify({ room: roomName })
    });
    if (!participantsResponse.ok) {
      const detail = await participantsResponse.text().catch(() => '');
      console.error('RiverMeet participant lookup failed:', participantsResponse.status, detail.slice(0, 300));
      return res.status(502).json({ error: 'Non riesco a verificare i dispositivi del partecipante.' });
    }
    const participantPayload = await participantsResponse.json();
    const target = (participantPayload.participants || []).find((item) => item.identity === participantIdentity);
    if (!target) return res.status(404).json({ error: 'Partecipante non presente nel meeting.' });

    const acceptedSources = mediaType === 'audio' ? ['MICROPHONE'] : ['CAMERA'];
    const acceptedTypes = mediaType === 'audio' ? ['AUDIO', 0] : ['VIDEO', 1];
    const track = (target.tracks || []).find((item) =>
      acceptedSources.includes(item.source) || (!item.source && acceptedTypes.includes(item.type))
    );
    if (!track?.sid) return res.status(409).json({ error: mediaType === 'audio' ? 'Il partecipante non ha un microfono attivo.' : 'Il partecipante non ha una videocamera attiva.' });
    if (track.muted === true) return res.status(200).json({ ok: true, mediaType, alreadyMuted: true });

    const muteResponse = await fetch(baseUrl + '/twirp/livekit.RoomService/MutePublishedTrack', {
      method: 'POST', headers,
      body: JSON.stringify({ room: roomName, identity: participantIdentity, track_sid: track.sid, muted: true })
    });
    if (!muteResponse.ok) {
      const detail = await muteResponse.text().catch(() => '');
      console.error('RiverMeet track control failed:', muteResponse.status, detail.slice(0, 300));
      return res.status(502).json({ error: 'LiveKit non ha confermato la disattivazione. Riprova.' });
    }
    return res.status(200).json({ ok: true, mediaType, muted: true });
  } catch (error) {
    console.error('RiverMeet track control:', error?.message || error);
    return res.status(503).json({ error: 'Non riesco a completare il controllo del dispositivo.' });
  }
}
