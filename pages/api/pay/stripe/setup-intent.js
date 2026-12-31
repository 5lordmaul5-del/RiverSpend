import { riverPayStripe, riverPayUser, riverPayCustomer, fail } from '../../../../lib/riverpay/stripe-server';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const auth = await riverPayUser(req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });
    const { consentAccepted, termsVersion, requestId } = req.body || {};
    if (consentAccepted !== true || typeof termsVersion !== 'string' || !termsVersion.trim() || !/^[A-Za-z0-9_-]{12,100}$/.test(requestId || '')) {
      return res.status(400).json({ error: 'Per registrare la carta devi confermare il consenso al suo salvataggio per usi futuri.' });
    }
    const stripe = riverPayStripe();
    const admin = auth.admin;
    const { error: schemaError } = await admin.from('rs_pay_consents').select('id').limit(1);
    if (schemaError) throw new Error('La struttura RiverPay deve essere aggiornata prima di registrare una carta.');
    const customer = await riverPayCustomer(admin, auth.user, stripe);
    const intent = await stripe.setupIntents.create({
      customer: customer.id,
      usage: 'off_session',
      payment_method_types: ['card'],
      metadata: { supabase_user_id: auth.user.id, service_code: 'RIVERPAY_GLOBAL' }
    }, { idempotencyKey: 'riverpay-setup-' + auth.user.id + '-' + requestId });
    const { error } = await admin.from('rs_pay_consents').insert({
      user_id: auth.user.id, service_code: 'RIVERPAY_GLOBAL', consent_type: 'card_on_file',
      terms_version: termsVersion, accepted_at: new Date().toISOString(),
      provider_reference: intent.id, idempotency_key: 'card-' + auth.user.id + '-' + requestId
    });
    if (error) throw error;
    return res.status(200).json({ ok: true, clientSecret: intent.client_secret, setupIntentId: intent.id, customerId: customer.id });
  } catch (error) { return fail(res, error); }
}
