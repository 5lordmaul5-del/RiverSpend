import { callSignalsGateway } from '../../../lib/signals-edge-gateway';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  const result = await callSignalsGateway(req, 'entitlement');
  return res.status(result.status).json(result.body);
}
