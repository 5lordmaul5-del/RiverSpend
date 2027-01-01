import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return res.status(503).json({ error: 'Catalogo abbonamenti non configurato.' });
  }

  const supabase = createClient(supabaseUrl, publishableKey);
  const { data, error } = await supabase
    .from('rs_membership_plans')
    .select('id,code,app_code,name,description,amount_cents,currency,billing_interval,features,checkout_enabled')
    .eq('is_published', true)
    .order('amount_cents', { ascending: true });

  if (error) {
    return res.status(503).json({ error: 'Catalogo abbonamenti temporaneamente non disponibile.' });
  }

  return res.status(200).json({
    mode: process.env.RIVERSPEND_BILLING_MODE || 'disabled',
    checkoutAvailable: false,
    plans: data || []
  });
}
