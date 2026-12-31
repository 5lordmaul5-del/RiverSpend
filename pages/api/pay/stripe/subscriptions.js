import { riverPayRecurringStripe, riverPayUser, riverPayCustomer, fail } from '../../../../lib/riverpay/stripe-server';

export default async function handler(req, res) {
  if (!['GET','POST','DELETE'].includes(req.method)) return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const auth = await riverPayUser(req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });
    if (req.method === 'GET') {
      const { data, error } = await auth.admin.from('rs_pay_subscriptions')
        .select('id,service_code,plan_code,status,amount_minor,currency,billing_interval,current_period_start,current_period_end,cancel_at_period_end,provider_subscription_id')
        .eq('user_id', auth.user.id).order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json({ subscriptions: data || [] });
    }

    const stripe = riverPayRecurringStripe();
    const customer = await riverPayCustomer(auth.admin, auth.user, stripe);

    const { subscriptionId, priceId, paymentMethodId, serviceCode, consentAccepted, termsVersion, idempotencyKey } = req.body || {};
    if (req.method === 'DELETE') {
      if (typeof subscriptionId !== 'string' || !subscriptionId.startsWith('sub_')) return res.status(400).json({ error: 'Abbonamento non valido.' });
      const { data: owned, error } = await auth.admin.from('rs_pay_subscriptions')
        .select('provider_subscription_id').eq('user_id', auth.user.id).eq('provider_subscription_id', subscriptionId).maybeSingle();
      if (error) throw error;
      if (!owned) return res.status(404).json({ error: 'Abbonamento non trovato.' });
      const updated = await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
      const { error: updateError } = await auth.admin.from('rs_pay_subscriptions').update({ cancel_at_period_end: true }).eq('user_id', auth.user.id).eq('provider_subscription_id', subscriptionId);
      if (updateError) throw updateError;
      return res.status(200).json({ ok: true, cancelAtPeriodEnd: updated.cancel_at_period_end, currentPeriodEnd: updated.current_period_end });
    }

    if (consentAccepted !== true || !termsVersion || typeof termsVersion !== 'string' ||
        !/^price_[A-Za-z0-9]+$/.test(priceId || '') || !/^pm_[A-Za-z0-9]+$/.test(paymentMethodId || '') ||
        !/^[A-Z0-9_]{2,40}$/.test(serviceCode || '') || !/^[A-Za-z0-9_-]{12,100}$/.test(idempotencyKey || '')) {
      return res.status(400).json({ error: 'Piano, carta, consenso esplicito, versione delle condizioni e chiave idempotente sono obbligatori.' });
    }
    const method = await stripe.paymentMethods.retrieve(paymentMethodId);
    if (method.customer !== customer.id) return res.status(403).json({ error: 'La carta selezionata non appartiene a questo account.' });
    const price = await stripe.prices.retrieve(priceId, { expand: ['product'] });
    const product = price.product;
    if (!price.active || !price.recurring || !product || product.deleted ||
        (price.metadata?.riverspend_service_code !== serviceCode && product.metadata?.riverspend_service_code !== serviceCode)) {
      return res.status(400).json({ error: 'Il piano non è attivo o non è autorizzato per questo servizio RiverSpend.' });
    }
    const consent = await auth.admin.from('rs_pay_consents').upsert({
      user_id: auth.user.id, service_code: serviceCode, consent_type: 'recurring_subscription',
      terms_version: termsVersion, amount_minor: price.unit_amount,
      currency: String(price.currency || 'eur').toUpperCase(),
      billing_interval: price.recurring.interval, accepted_at: new Date().toISOString(),
      provider_reference: price.id, idempotency_key: 'subscription-' + auth.user.id + '-' + idempotencyKey,
      metadata: { interval_count: price.recurring.interval_count || 1 }
    }, { onConflict: 'idempotency_key' }).select('id').single();
    if (consent.error) throw consent.error;

    const created = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: price.id }],
      default_payment_method: method.id,
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      expand: ['latest_invoice.payment_intent'],
      metadata: { supabase_user_id: auth.user.id, service_code: serviceCode, riverpay_consent_id: consent.data.id, terms_version: termsVersion }
    }, { idempotencyKey: 'riverpay-subscription-' + idempotencyKey });
    const invoice = created.latest_invoice;
    const intent = invoice && typeof invoice === 'object' ? invoice.payment_intent : null;
    const firstItem = created.items?.data?.[0];
    const periodStart = firstItem?.current_period_start || created.current_period_start;
    const periodEnd = firstItem?.current_period_end || created.current_period_end;
    const { error: saveError } = await auth.admin.from('rs_pay_subscriptions').upsert({
      user_id: auth.user.id, service_code: serviceCode, plan_code: product.metadata?.riverspend_plan_code || price.lookup_key || price.id,
      provider: 'stripe', provider_subscription_id: created.id, provider_customer_id: customer.id,
      provider_price_id: price.id, status: created.status, amount_minor: price.unit_amount,
      currency: String(price.currency || 'eur').toUpperCase(), billing_interval: price.recurring.interval,
      current_period_start: periodStart ? new Date(periodStart * 1000).toISOString() : null,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      cancel_at_period_end: created.cancel_at_period_end, consent_id: consent.data.id,
      metadata: { interval_count: price.recurring.interval_count || 1 }
    }, { onConflict: 'provider_subscription_id' });
    if (saveError) throw saveError;
    return res.status(200).json({
      ok: true, subscriptionId: created.id, status: created.status,
      paymentIntentClientSecret: intent?.client_secret || null,
      requiresAction: intent?.status === 'requires_action',
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000).toISOString() : null
    });
  } catch (error) { return fail(res, error); }
}
