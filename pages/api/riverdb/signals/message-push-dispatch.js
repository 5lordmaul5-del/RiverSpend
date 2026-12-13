import webpush from 'web-push';
import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';
import { getSignalsRiverDbStore } from '../../../../lib/riverdb/signals-runtime.mjs';
import { dispatchRiverDbMessagePush } from '../../../../infra/riverdb/src/space-signals-message-push.mjs';
import { createRiverDbMessagePushHandler } from '../../../../infra/riverdb/src/space-signals-message-push-handler.mjs';

function configureWebPush() {
  const publicKey = process.env.SIGNALS_VAPID_PUBLIC_KEY;
  const privateKey = process.env.SIGNALS_VAPID_PRIVATE_KEY;
  const subject = process.env.SIGNALS_VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error('Configurazione VAPID incompleta.');
  webpush.setVapidDetails(subject, publicKey, privateKey);
}

export default createRiverDbMessagePushHandler({
  createAdminClient: createSignalsAdminClient,
  getUser: getSignalsUser,
  getStore: getSignalsRiverDbStore,
  configurePush: configureWebPush,
  dispatch: ({ admin, message }) => dispatchRiverDbMessagePush({ admin, webpush, message })
});
