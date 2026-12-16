import webpush from 'web-push';
import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';

function configureWebPush() {
  const publicKey = process.env.SIGNALS_VAPID_PUBLIC_KEY;
  const privateKey = process.env.SIGNALS_VAPID_PRIVATE_KEY;
  const subject = process.env.SIGNALS_VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error('Configurazione VAPID incompleta.');
  webpush.setVapidDetails(subject, publicKey, privateKey);
}

async function notifyUsers(admin, userIds, payload, eventKind, eventId) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!uniqueIds.length) return { sent: 0, removed: 0 };
  const { data: rows, error } = await admin.from('rs_signals_push_subscriptions')
    .select('id,user_id,endpoint,p256dh,auth').in('user_id', uniqueIds);
  if (error) throw error;
  let sent = 0, removed = 0;
  await Promise.all((rows || []).map(async row => {
    const { error: claimError } = await admin.from('rs_signals_push_dispatches').insert({
      event_kind: eventKind, event_id: eventId, subscription_id: row.id
    });
    if (claimError?.code === '23505') return;
    if (claimError) { console.warn('Signals push dedupe claim failed:', claimError.message); return; }
    try {
      await webpush.sendNotification({
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth }
      }, JSON.stringify(payload), { TTL: 90, urgency: payload.kind?.startsWith('signals-') ? 'high' : 'normal' });
      sent++;
    } catch (error) {
      if (error?.statusCode === 404 || error?.statusCode === 410) {
        const { error: deleteError } = await admin.from('rs_signals_push_subscriptions').delete().eq('id', row.id);
        if (!deleteError) removed++;
      } else {
        await admin.from('rs_signals_push_dispatches').delete()
          .eq('event_kind', eventKind).eq('event_id', eventId).eq('subscription_id', row.id);
        console.warn('Signals Web Push delivery failed:', error?.statusCode || error?.message || error);
      }
    }
  }));
  return { sent, removed };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  try {
    const admin = createSignalsAdminClient();
    const { user, error } = await getSignalsUser(admin, req);
    if (error || !user) return res.status(401).json({ error: error || 'Sessione non valida.' });
    configureWebPush();

    const { kind, id } = req.body || {};
    if (kind === 'message' && typeof id === 'string') {
      const { data: message, error: messageError } = await admin.from('rs_chat_messages')
        .select('id,conversation_id,sender_id,message_type').eq('id', id).maybeSingle();
      if (messageError) throw messageError;
      if (!message || message.sender_id !== user.id) return res.status(404).json({ error: 'Messaggio non trovato.' });
      const { data: conversation, error: conversationError } = await admin.from('rs_chat_conversations')
        .select('participant_one,participant_two,conversation_type,group_name').eq('id', message.conversation_id).maybeSingle();
      if (conversationError) throw conversationError;
      if (!conversation) return res.status(404).json({ error: 'Conversazione non trovata.' });
      let recipients = [];
      if (conversation.conversation_type === 'group') {
        const { data: members, error: membersError } = await admin.from('rs_chat_conversation_members')
          .select('user_id').eq('conversation_id', message.conversation_id).is('left_at', null).neq('user_id', user.id);
        if (membersError) throw membersError;
        recipients = (members || []).map(row => row.user_id);
      } else {
        recipients = [conversation.participant_one, conversation.participant_two].filter(id => id && id !== user.id);
      }
      const result = await notifyUsers(admin, recipients, {
        kind: 'signals-message',
        title: 'RiverSignals',
        body: message.message_type === 'image' ? 'Hai ricevuto una foto.' : message.message_type === 'video' ? 'Hai ricevuto un video.' : 'Hai ricevuto un nuovo messaggio.',
        url: '/riverspace-signals',
        tag: 'signals-message-' + message.conversation_id
      }, 'message', message.id);
      return res.status(200).json({ ok: true, ...result });
    }

    if (kind === 'call' && typeof id === 'string') {
      const { data: signal, error: signalError } = await admin.from('rs_chat_call_signals')
        .select('id,conversation_id,call_id,sender_id,recipient_id,event_type,payload').eq('id', id).maybeSingle();
      if (signalError) throw signalError;
      if (!signal || signal.sender_id !== user.id || signal.event_type !== 'invite') return res.status(404).json({ error: 'Invito chiamata non trovato.' });
      const video = signal.payload?.kind === 'video';
      const result = await notifyUsers(admin, [signal.recipient_id], {
        kind: 'signals-call',
        title: video ? 'Videochiamata RiverSignals' : 'Chiamata RiverSignals',
        body: video ? 'Hai una videochiamata in arrivo.' : 'Hai una chiamata audio in arrivo.',
        url: '/riverspace-signals',
        tag: 'signals-call-' + signal.call_id,
        callId: signal.call_id,
        actions: [{ action: 'open', title: 'Apri Signals' }]
      }, 'call', signal.id);
      return res.status(200).json({ ok: true, ...result });
    }

    return res.status(400).json({ error: 'Tipo di notifica non valido.' });
  } catch (error) {
    console.error('Signals Web Push dispatch:', error?.message || error);
    return res.status(503).json({ error: 'Invio notifica push non disponibile.' });
  }
}
