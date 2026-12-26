import webpush from 'web-push';
import { callSignalsGateway } from '../../../../lib/signals-edge-gateway';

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
    configureWebPush();
    const prepared = await callSignalsGateway(req, 'push-dispatch', {
      kind: req.body?.kind,
      id: req.body?.id,
    });
    if (prepared.status !== 200 || !prepared.body?.ok) {
      return res.status(prepared.status).json(prepared.body);
    }

    let sent = 0;
    let removed = 0;
    const deliveries = Array.isArray(prepared.body.deliveries) ? prepared.body.deliveries : [];
    await Promise.all(deliveries.map(async (delivery) => {
      try {
        await webpush.sendNotification(
          { endpoint: delivery.endpoint, keys: delivery.keys },
          JSON.stringify(prepared.body.payload),
          { TTL: 90, urgency: prepared.body.payload?.kind?.startsWith('signals-') ? 'high' : 'normal' }
        );
        sent++;
      } catch (error) {
        const statusCode = error?.statusCode;
        const mode = statusCode === 404 || statusCode === 410 ? 'expired' : 'retry';
        const cleanup = await callSignalsGateway(req, 'push-cleanup', {
          mode,
          subscriptionId: delivery.subscriptionId,
          eventKind: delivery.eventKind,
          eventId: delivery.eventId,
        });
        if (cleanup.status !== 200) {
          console.warn('Signals push cleanup failed:', cleanup.body?.error || cleanup.status);
        }
        if (mode === 'expired' && cleanup.status === 200) removed++;
        if (mode === 'retry') console.warn('Signals Web Push delivery failed:', statusCode || error?.message || error);
      }
    }));
    return res.status(200).json({ ok: true, sent, removed });
  } catch (error) {
    console.error('Signals Web Push dispatch:', error?.message || error);
    return res.status(503).json({ error: 'Invio notifica push non disponibile.' });
  }
}
