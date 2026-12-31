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
  if (!secret || process.env.RIVERPAY_RECURRING_ENABLED !== 'true' || !secret.startsWith('sk_test_')) {
    const error = new Error('RiverPay recurring payments are available only in explicitly enabled Stripe test mode.');
    error.statusCode = 503;
    throw error;
  }
  return new Stripe(secret);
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
  const { data: existing, error } = await admin.from('rs_pay_customers')
    .select('provider_customer_id').eq('user_id', user.id).eq('provider', 'stripe').maybeSingle();
  if (error) throw error;
  if (existing?.provider_customer_id) {
    const customer = await stripe.customers.retrieve(existing.provider_customer_id);
    if (customer.deleted || customer.metadata?.supabase_user_id !== user.id) {
      throw new Error('Il profilo pagamenti non supera la verifica di proprietà.');
    }
    return customer;
  }
  const customer = await stripe.customers.create({
    email: user.email || undefined,
    metadata: { supabase_user_id: user.id, platform: 'RiverSpend' }
  }, { idempotencyKey: 'riverpay-customer-' + user.id });
  const { error: saveError } = await admin.from('rs_pay_customers').upsert({
    user_id: user.id, provider: 'stripe', provider_customer_id: customer.id
  }, { onConflict: 'user_id,provider' });
  if (saveError) throw saveError;
  return customer;
}

export function fail(res, error) {
  const status = Number(error?.statusCode) || 500;
  return res.status(status).json({ error: status === 500 ? 'Errore temporaneo RiverPay.' : error.message });
}
