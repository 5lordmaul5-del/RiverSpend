export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Allow', 'POST');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo non consentito.' });
  return res.status(410).json({ error: 'La conferma dei pagamenti SpaceSignals è disattivata durante il collaudo.' });
}
