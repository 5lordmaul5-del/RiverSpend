import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  // Safety gate: real payments remain disabled. Only an explicitly configured
  // Stripe test key can be used, and production checkout is never enabled here.
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY || '';
  if (process.env.RIVERSPEND_BILLING_MODE !== 'test' || !stripeSecretKey.startsWith('sk_test_')) {
    return res.status(503).json({ error: 'Pagamenti non attivi. RiverSpend Membership è in preparazione.' });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(503).json({ error: 'Servizio abbonamenti non configurato sul server.' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Autenticazione richiesta.' });

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user) return res.status(401).json({ error: 'Sessione non valida.' });

  const { planId } = req.body || {};
  if (!planId) return res.status(400).json({ error: 'planId obbligatorio.' });

  const { data: plan, error: planError } = await admin
    .from('rs_membership_plans')
    .select('id,code,app_code,name,amount_cents,currency,billing_interval,checkout_enabled')
    .eq('id', planId)
    .eq('is_published', true)
    .eq('checkout_enabled', true)
    .single();

  if (planError || !plan) return res.status(404).json({ error: 'Piano non disponibile per il checkout.' });
  if (plan.billing_interval === 'one_time' || plan.amount_cents <= 0) {
    return res.status(400).json({ error: 'Il piano non è configurato come abbonamento a pagamento.' });
  }

  const stripe = new Stripe(stripeSecretKey);
  const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.riverspend.com';
  const interval = plan.billing_interval === 'year' ? 'year' : 'month';

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: user.email || undefined,
      client_reference_id: String(user.id),
      line_items: [{
        quantity: 1,
        price_data: {
          currency: String(plan.currency || 'EUR').toLowerCase(),
          unit_amount: Number(plan.amount_cents),
          recurring: { interval },
          product_data: { name: plan.name }
        }
      }],
      subscription_data: {
        metadata: {
          user_id: String(user.id),
          plan_id: String(plan.id),
          plan_code: plan.code,
          app_code: plan.app_code
        }
      },
      metadata: {
        user_id: String(user.id),
        plan_id: String(plan.id),
        plan_code: plan.code,
        app_code: plan.app_code
      },
      success_url: origin + '/riverpay-membership?checkout=success&session_id={CHECKOUT_SESSION_ID}',
      cancel_url: origin + '/riverpay-membership?checkout=cancelled'
    }, {
      idempotencyKey: 'riverspend-membership-' + user.id + '-' + plan.id + '-' + Math.floor(Date.now() / 60000)
    });

    return res.status(200).json({ ok: true, url: session.url });
  } catch (error) {
    return res.status(502).json({ error: 'Non è stato possibile avviare il checkout di prova.' });
  }
}
