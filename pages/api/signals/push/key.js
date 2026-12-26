import { callSignalsGateway } from '../../../../lib/signals-edge-gateway';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito.' });
  const result = await callSignalsGateway(req, 'push-key');
  return res.status(result.status).json(result.body);
}
