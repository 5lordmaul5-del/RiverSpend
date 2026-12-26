export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito.' });
  const publicKey = process.env.SIGNALS_VAPID_PUBLIC_KEY || '';
  if (!publicKey) return res.status(503).json({ error: 'Chiave pubblica VAPID non configurata.' });
  return res.status(200).json({ publicKey });
}
