import webpush from 'web-push';
import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';
import { getSignalsRiverDbStore } from '../../../../lib/riverdb/signals-runtime.mjs';

function configureWebPush() {
  const publicKey = process.env.SIGNALS_VAPID_PUBLIC_KEY;
  const privateKey = process.env.SIGNALS_VAPID_PRIVATE_KEY;
  const subject = process.env.SIGNALS_VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error('Configurazione VAPID incompleta.');
  webpush.setVapidDetails(subject, publicKey, privateKey);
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

    const signalId = req.body?.id;
    if (typeof signalId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(signalId)) {
      return res.status(400).json({ error: 'Invito chiamata non valido.' });
    }

    const store = await getSignalsRiverDbStore();
    const identity = await store.resolveIdentity({ provider: 'supabase', subject: user.id });
    const invite = await store.getCallInviteForSender(
      { authenticated: true, userId: identity.userId, subject: user.id },
      signalId
    );
    if (!invite) return res.status(404).json({ error: 'Invito chiamata non trovato.' });

    configureWebPush();
    const { data: subscriptions, error: subscriptionsError } = await admin
      .from('rs_signals_push_subscriptions')
      .select('id,endpoint,p256dh,auth')
      .eq('user_id', invite.recipient_subject);
    if (subscriptionsError) throw subscriptionsError;

    let sent = 0;
    let removed = 0;
    await Promise.all((subscriptions || []).map(async (subscription) => {
      const { error: claimError } = await admin.from('rs_signals_push_dispatches').insert({
        event_kind: 'riverdb-call',
        event_id: invite.id,
        subscription_id: subscription.id
      });
      if (claimError?.code === '23505') return;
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

    return res.status(200).json({ ok: true, sent, removed });
  } catch (error) {
    console.error('RiverDB call push dispatch:', error?.code || error?.message || 'unknown');
    return res.status(503).json({ error: 'Invio notifica chiamata non disponibile.' });
  }
}
