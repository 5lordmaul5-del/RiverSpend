import { callSignalsGateway } from '../../../../lib/signals-edge-gateway';

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'POST, DELETE');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  const result = await callSignalsGateway(req, 'push-subscribe', {
    method: req.method,
    subscription: req.body?.subscription,
    endpoint: req.body?.endpoint,
  });
  return res.status(result.status).json(result.body);
}
