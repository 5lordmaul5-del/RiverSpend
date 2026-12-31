import { riverPayStripe, riverPayUser, riverPayCustomer, fail } from '../../../../lib/riverpay/stripe-server';

export default async function handler(req, res) {
  if (!['GET','POST','DELETE'].includes(req.method)) return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const auth = await riverPayUser(req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });
    const stripe = riverPayStripe();
    const customer = await riverPayCustomer(auth.admin, auth.user, stripe);
    if (req.method === 'GET') {
      const [methods, current] = await Promise.all([
        stripe.paymentMethods.list({ customer: customer.id, type: 'card' }),
        stripe.customers.retrieve(customer.id)
      ]);
      const defaultId = current.invoice_settings?.default_payment_method || null;
      return res.status(200).json({ methods: methods.data.map(pm => ({
        id: pm.id, brand: pm.card?.brand || 'card', last4: pm.card?.last4 || '',
        expMonth: pm.card?.exp_month || null, expYear: pm.card?.exp_year || null,
        isDefault: pm.id === defaultId
      })) });
    }
    const { paymentMethodId, action } = req.body || {};
    if (typeof paymentMethodId !== 'string' || !paymentMethodId.startsWith('pm_')) {
      return res.status(400).json({ error: 'Metodo di pagamento non valido.' });
    }
    const method = await stripe.paymentMethods.retrieve(paymentMethodId);
    if (method.customer !== customer.id) return res.status(403).json({ error: 'La carta non appartiene a questo account.' });
    if (req.method === 'POST' && action === 'default') {
      await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: method.id } });
      await stripe.paymentMethods.update(method.id, { metadata: { ...method.metadata, riverpay_default_for: auth.user.id } });
      return res.status(200).json({ ok: true, defaultPaymentMethodId: method.id });
    }
    if (req.method === 'DELETE') {
      const subscriptions = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 100 });
      const inUse = subscriptions.data.some(s => !['canceled','incomplete_expired'].includes(s.status) &&
        (s.default_payment_method === method.id || s.default_payment_method?.id === method.id ||
         s.items.data.some(item => item.price && s.default_payment_method === method.id)));
      if (inUse || (await stripe.customers.retrieve(customer.id)).invoice_settings?.default_payment_method === method.id) {
        return res.status(409).json({ error: 'Questa è la carta predefinita o è usata da un abbonamento. Imposta prima un’altra carta o annulla l’abbonamento.' });
      }
      await stripe.paymentMethods.detach(method.id);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Azione non supportata.' });
  } catch (error) { return fail(res, error); }
}
