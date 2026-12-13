import webpush from 'web-push';
import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';
import { getSignalsRiverDbStore } from '../../../../lib/riverdb/signals-runtime.mjs';
import { dispatchRiverDbCallPush } from '../../../../infra/riverdb/src/space-signals-call-push.mjs';
import { createRiverDbCallPushHandler } from '../../../../infra/riverdb/src/space-signals-call-push-handler.mjs';

function configureWebPush() {
  const publicKey = process.env.SIGNALS_VAPID_PUBLIC_KEY;
  const privateKey = process.env.SIGNALS_VAPID_PRIVATE_KEY;
  const subject = process.env.SIGNALS_VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error('Configurazione VAPID incompleta.');
  webpush.setVapidDetails(subject, publicKey, privateKey);
}

export default createRiverDbCallPushHandler({
  createAdminClient: createSignalsAdminClient,
  getUser: getSignalsUser,
  getStore: getSignalsRiverDbStore,
  configurePush: configureWebPush,
  dispatch: ({ admin, invite }) => dispatchRiverDbCallPush({ admin, webpush, invite })
});
