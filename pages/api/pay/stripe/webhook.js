import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

export const config = { api: { bodyParser: false } };

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

async function rawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function saveCard(admin, stripe, customerId, paymentMethodId) {
  if (!customerId || !paymentMethodId) return;
  const { data: customerRow, error: customerError } = await admin.from('rs_pay_customers')
    .select('user_id').eq('provider_customer_id', customerId).eq('provider', 'stripe').maybeSingle();
  if (customerError) throw customerError;
  if (!customerRow?.user_id) return;
  const [pm, customer] = await Promise.all([
    stripe.paymentMethods.retrieve(paymentMethodId),
    stripe.customers.retrieve(customerId)
  ]);
  if (pm.customer !== customerId || pm.type !== 'card') return;
  const isDefault = customer.invoice_settings?.default_payment_method === pm.id ||
    customer.invoice_settings?.default_payment_method?.id === pm.id;
  if (isDefault) {
    const { error: clearDefaultError } = await admin.from('rs_pay_methods').update({ is_default: false })
      .eq('user_id', customerRow.user_id).eq('provider', 'stripe');
    if (clearDefaultError) throw clearDefaultError;
  }
  const { error: saveMethodError } = await admin.from('rs_pay_methods').upsert({
    user_id: customerRow.user_id, provider: 'stripe', provider_payment_method_id: pm.id,
    card_brand: pm.card?.brand || null, card_last4: pm.card?.last4 || null,
    exp_month: pm.card?.exp_month || null, exp_year: pm.card?.exp_year || null,
    is_default: isDefault, status: 'active'
  }, { onConflict: 'user_id,provider,provider_payment_method_id' });
  if (saveMethodError) throw saveMethodError;
}

async function syncSubscription(admin, stripe, subscription) {
  const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer?.id;
  const { data: customerRow, error: customerError } = await admin.from('rs_pay_customers')
    .select('user_id').eq('provider_customer_id', customerId).eq('provider', 'stripe').maybeSingle();
  if (customerError) throw customerError;
  const userId = subscription.metadata?.supabase_user_id || customerRow?.user_id;
  if (!userId) return;
  const item = subscription.items?.data?.[0];
  const price = item?.price;
  const product = price?.product && typeof price.product === 'object' ? price.product : null;
  const periodStart = item?.current_period_start || subscription.current_period_start;
  const periodEnd = item?.current_period_end || subscription.current_period_end;
  const { error: subscriptionError } = await admin.from('rs_pay_subscriptions').upsert({
    user_id: userId,
    service_code: subscription.metadata?.service_code || product?.metadata?.riverspend_service_code || 'RIVERSPEND',
    plan_code: product?.metadata?.riverspend_plan_code || price?.lookup_key || price?.id || null,
    provider: 'stripe', provider_subscription_id: subscription.id, provider_customer_id: customerId,
    provider_price_id: price?.id || 'unknown', status: subscription.status,
    amount_minor: price?.unit_amount ?? null, currency: price?.currency ? price.currency.toUpperCase() : null,
    billing_interval: price?.recurring?.interval || null,
    current_period_start: periodStart ? new Date(periodStart * 1000).toISOString() : null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    canceled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000).toISOString() : null,
    consent_id: subscription.metadata?.riverpay_consent_id || null,
    metadata: { cancel_at: subscription.cancel_at || null }
  }, { onConflict: 'provider_subscription_id' });
  if (subscriptionError) throw subscriptionError;
}

async function syncInvoice(admin, stripe, invoice) {
  const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
  const subscriptionId = invoice.subscription ||
    invoice.parent?.subscription_details?.subscription ||
    invoice.lines?.data?.[0]?.parent?.subscription_item_details?.subscription || null;
  const { data: customerRow, error: customerError } = await admin.from('rs_pay_customers')
    .select('user_id').eq('provider_customer_id', customerId).eq('provider', 'stripe').maybeSingle();
  if (customerError) throw customerError;
  let subscriptionRow = null;
  if (subscriptionId) {
    const found = await admin.from('rs_pay_subscriptions').select('user_id,service_code')
      .eq('provider_subscription_id', subscriptionId).maybeSingle();
    if (found.error) throw found.error;
    subscriptionRow = found.data;
    if (!subscriptionRow) {
      const providerSubscription = await stripe.subscriptions.retrieve(subscriptionId);
      const metadataUserId = providerSubscription.metadata?.supabase_user_id;
      if (metadataUserId) {
        subscriptionRow = { user_id: metadataUserId, service_code: providerSubscription.metadata?.service_code || null };
      }
    }
  }
  const userId = subscriptionRow?.user_id || customerRow?.user_id;
  if (!userId) return;
  const period = invoice.lines?.data?.[0]?.period || {};
  const paidAt = invoice.status_transitions?.paid_at;
  const { error: invoiceError } = await admin.from('rs_pay_invoices').upsert({
    user_id: userId, provider_invoice_id: invoice.id,
    provider_subscription_id: subscriptionId, service_code: subscriptionRow?.service_code || null,
    status: invoice.status || 'unknown', amount_due_minor: invoice.amount_due ?? null,
    amount_paid_minor: invoice.amount_paid ?? null, currency: invoice.currency ? invoice.currency.toUpperCase() : null,
    hosted_invoice_url: invoice.hosted_invoice_url || null, invoice_pdf_url: invoice.invoice_pdf || null,
    period_start: period.start ? new Date(period.start * 1000).toISOString() : null,
    period_end: period.end ? new Date(period.end * 1000).toISOString() : null,
    paid_at: paidAt ? new Date(paidAt * 1000).toISOString() : null
  }, { onConflict: 'provider_invoice_id' });
  if (invoiceError) throw invoiceError;
}

async function handleRecurringEvent(admin, stripe, event) {
  const object = event.data.object;
  switch (event.type) {
    case 'setup_intent.succeeded':
      if (object.payment_method) {
        const customer = await stripe.customers.retrieve(object.customer);
        if (!customer.deleted && !customer.invoice_settings?.default_payment_method) {
          await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: object.payment_method } });
        }
        await stripe.paymentMethods.update(object.payment_method, { allow_redisplay: 'always' });
      }
      await saveCard(admin, stripe, object.customer, object.payment_method);
      break;
    case 'payment_method.attached':
      await saveCard(admin, stripe, object.customer, object.id);
      break;
    case 'payment_method.detached':
      const { error } = await admin.from('rs_pay_methods').update({ status: 'detached', is_default: false })
        .eq('provider_payment_method_id', object.id).eq('provider', 'stripe');
      if (error) throw error;
      break;
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(admin, stripe, object);
      break;
    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.payment_action_required':
      await syncInvoice(admin, stripe, object);
      break;
    default:
      break;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!supabaseUrl || !serviceRoleKey || !stripeSecretKey || !webhookSecret) {
    return res.status(503).json({ error: 'Stripe webhook non ancora configurato sul server.' });
  }

  const stripe = new Stripe(stripeSecretKey);
  const signature = req.headers['stripe-signature'];
  if (!signature) return res.status(400).json({ error: 'Firma Stripe mancante.' });

  let event;
  try {
    event = stripe.webhooks.constructEvent(await rawBody(req), signature, webhookSecret);
  } catch {
    return res.status(400).json({ error: 'Firma webhook non valida.' });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const recurringEvents = new Set([
    'setup_intent.succeeded', 'payment_method.attached', 'payment_method.detached',
    'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted',
    'invoice.paid', 'invoice.payment_failed', 'invoice.payment_action_required'
  ]);
  if (recurringEvents.has(event.type)) {
    const object = event.data.object;
    const eventRow = {
      provider: 'stripe', provider_event_id: event.id, event_type: event.type,
      object_id: object.id || null, processing_status: 'processing'
    };
    const inserted = await admin.from('rs_pay_provider_events').insert(eventRow).select('id').maybeSingle();
    if (inserted.error && ['42P01','PGRST205'].includes(inserted.error.code)) {
      return res.status(200).json({ received: true, recurringSync: 'waiting_for_database_migration' });
    }
    let eventRowId = inserted.data?.id;
    if (inserted.error) {
      const existing = await admin.from('rs_pay_provider_events').select('id,processing_status')
        .eq('provider', 'stripe').eq('provider_event_id', event.id).maybeSingle();
      if (existing.data?.processing_status === 'processed') return res.status(200).json({ received: true, duplicate: true });
      if (!existing.data) return res.status(500).json({ error: 'Impossibile registrare l’evento Stripe.' });
      eventRowId = existing.data.id;
      await admin.from('rs_pay_provider_events').update({ processing_status: 'processing', last_error: null })
        .eq('id', eventRowId);
    }
    try {
      await handleRecurringEvent(admin, stripe, event);
      await admin.from('rs_pay_provider_events').update({
        processing_status: 'processed', processed_at: new Date().toISOString(), last_error: null
      }).eq('id', eventRowId);
      return res.status(200).json({ received: true });
    } catch (error) {
      await admin.from('rs_pay_provider_events').update({
        processing_status: 'failed', last_error: String(error?.message || 'processing error').slice(0, 500)
      }).eq('id', eventRowId);
      return res.status(500).json({ error: 'Elaborazione evento RiverPay non riuscita.' });
    }
  }

  if (event.type !== 'checkout.session.completed') return res.status(200).json({ received: true });

  const session = event.data.object;
  if (session.payment_status !== 'paid') return res.status(200).json({ received: true });

  const orderId = session.metadata?.order_id || session.client_reference_id;
  if (!orderId) return res.status(400).json({ error: 'order_id mancante nel webhook.' });

  const { data: order, error: orderError } = await admin
    .from('orders')
    .select('id,total,currency,buyer_id,status,payment_status')
    .eq('id', orderId)
    .single();

  if (orderError || !order) return res.status(404).json({ error: 'Ordine non trovato.' });
  // Stripe can legitimately redeliver checkout.session.completed. If this exact
  // Checkout Session has already been recorded for this order, acknowledge it
  // without creating another transaction or treasury allocation.
  if (order.payment_status === 'paid') {
    const { data: recordedPayment, error: recordedPaymentError } = await admin
      .from('payment_orders')
      .select('id,order_reference,status,provider,provider_order_id')
      .eq('provider', 'stripe')
      .eq('provider_order_id', session.id)
      .maybeSingle();

    if (recordedPaymentError) {
      return res.status(500).json({ error: 'Impossibile verificare il pagamento già registrato.' });
    }
    if (
      recordedPayment &&
      String(recordedPayment.order_reference) === String(order.id) &&
      recordedPayment.status === 'paid'
    ) {
      return res.status(200).json({ received: true, duplicate: true });
    }
    return res.status(409).json({ error: 'Ordine già pagato con una sessione Stripe differente o non verificabile.' });
  }

  if (order.status !== 'pending') {
    return res.status(409).json({ error: 'Ordine non pronto per il pagamento.' });
  }

  const amount = Number(session.amount_total || 0) / 100;
  const currency = String(session.currency || '').toUpperCase();
  const expectedAmount = Number(order.total || 0);
  const expectedCurrency = String(order.currency || 'EUR').toUpperCase();
  if (!Number.isFinite(amount) || Math.round(amount * 100) !== Math.round(expectedAmount * 100) || currency !== expectedCurrency) {
    return res.status(409).json({ error: 'Importo o valuta Stripe non corrispondono al totale dell’ordine.' });
  }

  const idempotencyKey = 'stripe-' + session.id;
  const { data: paymentOrder, error: paymentOrderError } = await admin
    .from('payment_orders')
    .upsert({
      user_id: order.buyer_id, order_reference: order.id, amount, currency, status: 'paid',
      provider: 'stripe', provider_order_id: session.id, idempotency_key: idempotencyKey,
      metadata: { stripe_session_id: session.id, payment_intent: session.payment_intent || null }
    }, { onConflict: 'idempotency_key' }).select('id').single();
  if (paymentOrderError) return res.status(500).json({ error: paymentOrderError.message });

  const { data: existingTx } = await admin.from('payment_transactions').select('id')
    .eq('payment_order_id', paymentOrder.id).eq('provider', 'stripe').eq('type', 'payment').limit(1);
  if (!existingTx?.length) {
    const { error: txError } = await admin.from('payment_transactions').insert({
      payment_order_id: paymentOrder.id, user_id: order.buyer_id, provider: 'stripe',
      provider_transaction_id: String(session.payment_intent || session.id), type: 'payment',
      status: 'succeeded', amount, currency,
      raw_reference: { stripe_session_id: session.id, event_id: event.id }
    });
    if (txError) return res.status(500).json({ error: txError.message });
  }

  const { error: treasuryError } = await admin.rpc('rs_create_treasury_allocation', {
    p_order_id: String(order.id), p_payment_id: paymentOrder.id, p_gross_amount: amount,
    p_currency: currency, p_rule_id: null, p_revenue_source_code: 'SHOP_COMMISSION'
  });
  if (treasuryError) return res.status(500).json({ error: treasuryError.message });

  const { error: orderUpdateError } = await admin.from('orders')
    .update({ payment_status: 'paid', status: 'confirmed' })
    .eq('id', order.id).eq('payment_status', 'unpaid');
  if (orderUpdateError) return res.status(500).json({ error: orderUpdateError.message });
  return res.status(200).json({ received: true });
}
