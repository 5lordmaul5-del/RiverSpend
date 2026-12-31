import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

export function riverPayAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('RiverPay server configuration incomplete.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function riverPayStripe() {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret || !secret.startsWith('sk_test_')) {
    const error = new Error('RiverPay richiede una chiave Stripe di test valida.');
    error.statusCode = 503;
    throw error;
  }
  return new Stripe(secret);
}

export function riverPayRecurringStripe() {
  if (process.env.RIVERPAY_RECURRING_ENABLED !== 'true') {
    const error = new Error('Gli abbonamenti ricorrenti RiverPay sono disabilitati.');
    error.statusCode = 503;
    throw error;
  }
  return riverPayStripe();
}

export async function riverPayUser(req) {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return { error: 'Autenticazione richiesta.', status: 401 };
  const admin = riverPayAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return { error: 'Sessione non valida.', status: 401 };
  return { admin, user: data.user };
}

export async function riverPayCustomer(admin, user, stripe) {
  const lookup = await admin.from('rs_pay_customers')
    .select('provider_customer_id').eq('user_id', user.id).eq('provider', 'stripe').maybeSingle();
  const tableUnavailable = Boolean(lookup.error && ['42P01','PGRST205'].includes(lookup.error.code));
  if (lookup.error && !tableUnavailable) throw lookup.error;
  if (lookup.data?.provider_customer_id) {
    const customer = await stripe.customers.retrieve(lookup.data.provider_customer_id);
    if (!customer.deleted && customer.metadata?.supabase_user_id === user.id) return customer;
    if (!tableUnavailable) throw new Error('Il profilo pagamenti non supera la verifica di proprietà.');
  }

  // Also recover the provider customer if the schema migration has not yet
  // reached this environment; the stable metadata key prevents duplicates.
  const existing = await stripe.customers.search({
    query: "metadata['supabase_user_id']:'" + user.id + "'",
    limit: 1
  });
  let customer = existing.data?.find(item => !item.deleted && item.metadata?.supabase_user_id === user.id);
  if (!customer) {
    customer = await stripe.customers.create({
      email: user.email || undefined,
      metadata: { supabase_user_id: user.id, platform: 'RiverSpend' }
    }, { idempotencyKey: 'riverpay-customer-' + user.id });
  }
  if (!tableUnavailable) {
    const { error } = await admin.from('rs_pay_customers').upsert({
      user_id: user.id, provider: 'stripe', provider_customer_id: customer.id
    }, { onConflict: 'user_id,provider' });
    if (error) throw error;
  }
  return customer;
}

export function fail(res, error) {
  const status = Number(error?.statusCode) || 500;
  return res.status(status).json({ error: status === 500 ? 'Errore temporaneo RiverPay.' : error.message });
}
