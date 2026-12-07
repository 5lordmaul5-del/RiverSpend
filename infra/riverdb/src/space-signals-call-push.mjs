/** Deliver a minimal push for a verified RiverDB call invite. */
export async function dispatchRiverDbCallPush({ admin, webpush, invite }) {
  if (!admin || !webpush || !invite?.id || !invite?.recipient_subject || !invite?.call_id) {
    throw new TypeError('riverdb_call_push_dependencies_required');
  }
  const { data: subscriptions, error: subscriptionsError } = await admin
    .from('rs_signals_push_subscriptions')
    .select('id,endpoint,p256dh,auth')
    .eq('user_id', invite.recipient_subject);
  if (subscriptionsError) throw subscriptionsError;

  let sent = 0;
  let removed = 0;
  let duplicate = 0;
  await Promise.all((subscriptions || []).map(async (subscription) => {
    const { error: claimError } = await admin.from('rs_signals_push_dispatches').insert({
      event_kind: 'riverdb-call',
      event_id: invite.id,
      subscription_id: subscription.id
    });
    if (claimError?.code === '23505') { duplicate++; return; }
    if (claimError) {
      console.warn('RiverDB call push dedupe claim failed:', claimError.message);
      return;
    }

    const video = invite.call_kind === 'video';
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth }
      }, JSON.stringify({
        kind: 'signals-call',
        title: video ? 'Videochiamata RiverSignals' : 'Chiamata RiverSignals',
        body: video ? 'Hai una videochiamata in arrivo.' : 'Hai una chiamata audio in arrivo.',
        url: '/riverspace-signals',
        tag: 'riverdb-call-' + invite.call_id
      }), { TTL: 90, urgency: 'high' });
      sent++;
    } catch (pushError) {
      if (pushError?.statusCode === 404 || pushError?.statusCode === 410) {
        const { error: deleteError } = await admin.from('rs_signals_push_subscriptions')
          .delete().eq('id', subscription.id);
        if (!deleteError) removed++;
      } else {
        await admin.from('rs_signals_push_dispatches').delete()
          .eq('event_kind', 'riverdb-call').eq('event_id', invite.id)
          .eq('subscription_id', subscription.id);
        console.warn('RiverDB call Web Push delivery failed:', pushError?.statusCode || pushError?.message || pushError);
      }
    }
  }));
  return { sent, removed, duplicate };
}
