export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  return res.status(200).json({
    ok: true,
    configured: false,
    unlocked: false,
    priceCents: 0,
    currency: 'EUR',
    paymentsAvailable: false,
    testMode: true,
    message: 'Accesso e funzioni di collaudo sono verificati dal controllo tester autenticato. I pagamenti sono disattivati.'
  });
}
