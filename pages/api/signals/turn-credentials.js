import { createHmac } from 'node:crypto';
import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';

function parseTurnUrls(value) {
  return String(value || '').split(',').map(url => url.trim()).filter(Boolean);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const admin = createSignalsAdminClient();
    const { user, error } = await getSignalsUser(admin, req);
    if (error || !user) return res.status(401).json({ error: error || 'Sessione non valida.' });

    const iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];
    const urls = parseTurnUrls(process.env.SIGNALS_TURN_URLS);
    const secret = process.env.SIGNALS_TURN_SHARED_SECRET;
    if (urls.length && secret) {
      const ttl = Math.max(60, Math.min(86400, Number(process.env.SIGNALS_TURN_TTL_SECONDS) || 3600));
      const username = String(Math.floor(Date.now() / 1000) + ttl) + ':' + user.id;
      const credential = createHmac('sha1', secret).update(username).digest('base64');
      iceServers.push({ urls, username, credential });
    }
    return res.status(200).json({ iceServers, turnAvailable: iceServers.length > 2 });
  } catch (error) {
    console.error('Signals TURN credentials:', error?.message || error);
    return res.status(503).json({ error: 'Configurazione ICE/TURN non disponibile.' });
  }
}
