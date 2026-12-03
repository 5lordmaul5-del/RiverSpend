import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';

function validSubscription(value) {
  if (!value || typeof value.endpoint !== 'string' || typeof value.keys?.p256dh !== 'string' ||
      value.keys.p256dh.length < 20 || typeof value.keys?.auth !== 'string' || value.keys.auth.length < 10) return false;
  try {
    const url = new URL(value.endpoint);
    const host = url.hostname.toLowerCase();
    const allowed = host === 'fcm.googleapis.com' || host === 'fcmregistrations.googleapis.com' ||
      host === 'updates.push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com') ||
      host === 'web.push.apple.com' || host.endsWith('.push.apple.com') ||
      host.endsWith('.notify.windows.com');
    return url.protocol === 'https:' && allowed;
  } catch { return false; }
}

export default async function handler(req, res) {
  try {
    const admin = createSignalsAdminClient();
    const { user, error } = await getSignalsUser(admin, req);
    if (error || !user) return res.status(401).json({ error: error || 'Sessione non valida.' });

    if (req.method === 'POST') {
      const subscription = req.body?.subscription;
      if (!validSubscription(subscription)) return res.status(400).json({ error: 'Sottoscrizione Web Push non valida.' });
      const { error: saveError } = await admin.from('rs_signals_push_subscriptions').upsert({
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        expiration_time: subscription.expirationTime || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'endpoint' });
      if (saveError) throw saveError;
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const endpoint = req.body?.endpoint;
      if (typeof endpoint !== 'string' || !endpoint.startsWith('https://')) return res.status(400).json({ error: 'Endpoint non valido.' });
      const { error: deleteError } = await admin.from('rs_signals_push_subscriptions')
        .delete().eq('user_id', user.id).eq('endpoint', endpoint);
      if (deleteError) throw deleteError;
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'POST, DELETE');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  } catch (error) {
    console.error('Signals push subscription:', error?.message || error);
    return res.status(503).json({ error: 'Non è stato possibile salvare la notifica su questo dispositivo.' });
  }
}
