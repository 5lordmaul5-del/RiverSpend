/** Deliver privacy-preserving pushes for verified RiverDB messages. */
export async function dispatchRiverDbMessagePush({ admin, webpush, message }) {
  if (!admin || !webpush || !message?.id || !message?.recipient_subject) {
    throw new TypeError('riverdb_message_push_dependencies_required');
  }
  const { data: subscriptions, error: subscriptionsError } = await admin
    .from('rs_signals_push_subscriptions')
    .select('id,endpoint,p256dh,auth')
    .eq('user_id', message.recipient_subject);
  if (subscriptionsError) throw subscriptionsError;
  let sent = 0, removed = 0, duplicate = 0;
  await Promise.all((subscriptions || []).map(async subscription => {
    const { error: claimError } = await admin.from('rs_signals_push_dispatches').insert({
      event_kind: 'message', event_id: message.id, subscription_id: subscription.id
    });
    if (claimError?.code === '23505') { duplicate++; return; }
    if (claimError) {
      console.warn('RiverDB message push dedupe claim failed:', claimError.message);
      return;
    }
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth }
      }, JSON.stringify({
        kind: 'signals-message',
        title: 'Nuovo messaggio SpaceSignals',
        body: 'Hai ricevuto un nuovo messaggio.',
        url: '/riverspace-signals',
        tag: 'riverdb-message-' + message.id
      }), { TTL: 60 * 60, urgency: 'normal' });
      sent++;
    } catch (pushError) {
      if (pushError?.statusCode === 404 || pushError?.statusCode === 410) {
        const { error: deleteError } = await admin.from('rs_signals_push_subscriptions')
          .delete().eq('id', subscription.id);
        if (!deleteError) removed++;
      } else {
        await admin.from('rs_signals_push_dispatches').delete()
          .eq('event_kind', 'message').eq('event_id', message.id).eq('subscription_id', subscription.id);
        console.warn('RiverDB message Web Push delivery failed:', pushError?.statusCode || pushError?.message || pushError);
      }
    }
  }));
  return { sent, removed, duplicate };
}
