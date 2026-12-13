import {
  createSignalsAdminClient,
  getSignalsPayPalConfig,
  getSignalsUser
} from '../../../lib/signals-lifetime-paypal';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  try {
    const admin = createSignalsAdminClient();
    const { user, error: authError } = await getSignalsUser(admin, req);
    if (!user) return res.status(401).json({ error: authError });

    const { data: tester, error: testerError } = await admin.from('signals_testers')
      .select('user_id')
      .eq('user_id', user.id)
      .eq('active', true)
      .maybeSingle();

    if (testerError && !['42P01', 'PGRST205'].includes(testerError.code)) throw testerError;

    const { data, error } = await admin.from('signals_lifetime_unlocks')
      .select('id,price_cents,currency,paid_at')
      .eq('user_id', user.id)
      .eq('product_code', 'SIGNALS_LIFETIME')
      .eq('status', 'active')
      .maybeSingle();

    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      return res.status(200).json({
        ok: true, configured: false, unlocked: Boolean(tester), isTester: Boolean(tester),
        priceCents: 200, currency: 'EUR', paymentsAvailable: false
      });
    }
    if (error) throw error;

    const payments = getSignalsPayPalConfig();
    const isTester = Boolean(tester);
    return res.status(200).json({
      ok: true,
      configured: true,
      unlocked: isTester || Boolean(data),
      isTester,
      purchasedAt: data?.paid_at || null,
      priceCents: 200,
      currency: 'EUR',
      paymentsAvailable: isTester ? false : payments.enabled,
      paymentMessage: isTester ? 'Accesso tester attivo: pagamenti disabilitati.' : (payments.enabled ? null : payments.reason)
    });
  } catch (error) {
    return res.status(503).json({
      error: error?.message || 'Verifica accesso Signals temporaneamente non disponibile.',
      unlocked: false,
      configured: false
    });
  }
}
