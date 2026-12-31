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
      const { error: clearError } = await auth.admin.from('rs_pay_methods').update({ is_default: false }).eq('user_id', auth.user.id).eq('provider', 'stripe');
      if (clearError) throw clearError;
      const { error: saveError } = await auth.admin.from('rs_pay_methods').upsert({ user_id: auth.user.id, provider: 'stripe', provider_payment_method_id: method.id, card_brand: method.card?.brand || null, card_last4: method.card?.last4 || null, exp_month: method.card?.exp_month || null, exp_year: method.card?.exp_year || null, is_default: true, status: 'active' }, { onConflict: 'user_id,provider,provider_payment_method_id' });
      if (saveError) throw saveError;
      return res.status(200).json({ ok: true, defaultPaymentMethodId: method.id });
    }
    if (req.method === 'DELETE') {
      const subscriptions = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 100 });
      const inUse = subscriptions.data.some(s => !['canceled','incomplete_expired'].includes(s.status) &&
        (s.default_payment_method === method.id || s.default_payment_method?.id === method.id));
      if (inUse) {
        return res.status(409).json({ error: 'Questa carta è utilizzata da un abbonamento attivo. Cambia prima il metodo di pagamento o annulla l’abbonamento.' });
      }
      const currentCustomer = await stripe.customers.retrieve(customer.id);
      const currentDefault = currentCustomer.invoice_settings?.default_payment_method;
      if (currentDefault === method.id || currentDefault?.id === method.id) {
        await stripe.customers.update(customer.id, {
          invoice_settings: { default_payment_method: '' }
        });
      }
      await stripe.paymentMethods.detach(method.id);
      const { error: detachError } = await auth.admin.from('rs_pay_methods').update({ status: 'detached', is_default: false }).eq('provider_payment_method_id', method.id).eq('user_id', auth.user.id);
      if (detachError) throw detachError;
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Azione non supportata.' });
  } catch (error) { return fail(res, error); }
}
