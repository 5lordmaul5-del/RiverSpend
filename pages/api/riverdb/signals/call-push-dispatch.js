import webpush from 'web-push';
import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';
import { getSignalsRiverDbStore } from '../../../../lib/riverdb/signals-runtime.mjs';
import { dispatchRiverDbCallPush } from '../../../../infra/riverdb/src/space-signals-call-push.mjs';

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
    const result = await dispatchRiverDbCallPush({ admin, webpush, invite });

    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error('RiverDB call push dispatch:', error?.code || error?.message || 'unknown');
    return res.status(503).json({ error: 'Invio notifica chiamata non disponibile.' });
  }
}
