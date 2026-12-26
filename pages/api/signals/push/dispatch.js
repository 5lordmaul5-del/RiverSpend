import { callSignalsGateway } from '../../../../lib/signals-edge-gateway';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  const result = await callSignalsGateway(req, 'push-dispatch', {
    kind: req.body?.kind,
    id: req.body?.id,
  });
  return res.status(result.status).json(result.body);
}
