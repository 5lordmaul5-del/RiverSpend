import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function unixDate(value) {
  return value ? new Date(value * 1000).toISOString() : null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const secretKey = process.env.STRIPE_SECRET_KEY || '';
  const webhookSecret = process.env.STRIPE_MEMBERSHIP_WEBHOOK_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.RIVERSPEND_BILLING_MODE !== 'test' || !secretKey.startsWith('sk_test_') ||
      !webhookSecret || !supabaseUrl || !serviceRoleKey) {
    return res.status(503).json({ error: 'Webhook abbonamenti non configurato in modalità test.' });
  }

  const signature = req.headers['stripe-signature'];
  if (!signature) return res.status(400).json({ error: 'Firma Stripe mancante.' });

  const stripe = new Stripe(secretKey);
  let event;
  try {
    event = stripe.webhooks.constructEvent(await readRawBody(req), signature, webhookSecret);
  } catch {
    return res.status(400).json({ error: 'Firma webhook non valida.' });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { error: eventError } = await admin.from('rs_membership_events').insert({
    provider_event_id: event.id,
    event_type: event.type,
    payload_summary: { livemode: Boolean(event.livemode), object_id: event.data?.object?.id || null }
  });

  if (eventError?.code === '23505') return res.status(200).json({ received: true, duplicate: true });
  if (eventError) return res.status(500).json({ error: 'Impossibile registrare l’evento.' });

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      if (session.mode === 'subscription' && session.subscription) {
        const subscription = await stripe.subscriptions.retrieve(String(session.subscription));
        await upsertSubscription(admin, subscription, session.metadata || subscription.metadata || {});
      }
    } else if (event.type.startsWith('customer.subscription.')) {
      const subscription = event.data.object;
      await upsertSubscription(admin, subscription, subscription.metadata || {});
    } else if (event.type === 'invoice.payment_failed' || event.type === 'invoice.paid') {
      const invoice = event.data.object;
      const subscriptionId = typeof invoice.subscription === 'string'
        ? invoice.subscription
        : invoice.subscription?.id;
      if (subscriptionId) {
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        await upsertSubscription(admin, subscription, subscription.metadata || {});
      }
    }
    return res.status(200).json({ received: true });
  } catch {
    // Stripe retries non-2xx responses. Remove the event marker so a retry can process it.
    await admin.from('rs_membership_events').delete().eq('provider_event_id', event.id);
    return res.status(500).json({ error: 'Elaborazione evento abbonamento non riuscita.' });
  }
}

async function upsertSubscription(admin, subscription, metadata) {
  const userId = metadata.user_id;
  const planId = metadata.plan_id;
  if (!userId || !planId) throw new Error('Missing subscription metadata');

  const { error } = await admin.from('rs_memberships').upsert({
    user_id: userId,
    plan_id: planId,
    app_code: metadata.app_code || 'ECOSYSTEM',
    provider: 'stripe',
    provider_customer_id: typeof subscription.customer === 'string' ? subscription.customer : subscription.customer?.id,
    provider_subscription_id: subscription.id,
    status: subscription.status,
    current_period_start: unixDate(subscription.current_period_start),
    current_period_end: unixDate(subscription.current_period_end),
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    canceled_at: unixDate(subscription.canceled_at),
    metadata: { stripe_status: subscription.status }
  }, { onConflict: 'provider_subscription_id' });

  if (error) throw error;
}
