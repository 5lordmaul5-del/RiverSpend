import {
  createSignalsAdminClient,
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

    // Open testing mode: every authenticated guest/user can test all SpaceSignals
    // features. Checkout and payment gates stay disabled until testing is closed.
    return res.status(200).json({
      ok: true,
      configured: true,
      unlocked: true,
      isTester: false,
      testingMode: true,
      purchasedAt: null,
      priceCents: 0,
      currency: 'EUR',
      paymentsAvailable: false,
      paymentMessage: 'Modalità collaudo aperta: tutte le funzioni sono abilitate e i pagamenti sono disattivati.'
    });
  } catch (error) {
    return res.status(503).json({
      error: error?.message || 'Verifica accesso Signals temporaneamente non disponibile.',
      unlocked: false,
      configured: false
    });
  }
}
