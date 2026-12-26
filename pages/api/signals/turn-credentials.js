import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function parseTurnUrls(value) {
  return String(value || '').split(',').map(url => url.trim()).filter(Boolean);
}

function readBearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const token = readBearerToken(req);
    if (!url || !publishableKey || !token) {
      return res.status(401).json({ error: 'Sessione RiverSpend mancante o configurazione pubblica incompleta.' });
    }

    // Token verification does not require the service-role key. This endpoint
    // only validates the caller and returns ephemeral ICE credentials; it does
    // not perform privileged database operations.
    const authClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Sessione RiverSpend non valida.' });
    }

    const iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];
    const urls = parseTurnUrls(process.env.SIGNALS_TURN_URLS);
    const secret = process.env.SIGNALS_TURN_SHARED_SECRET;
    if (urls.length && secret) {
      const ttl = Math.max(60, Math.min(86400, Number(process.env.SIGNALS_TURN_TTL_SECONDS) || 3600));
      const username = String(Math.floor(Date.now() / 1000) + ttl) + ':' + data.user.id;
      const credential = createHmac('sha1', secret).update(username).digest('base64');
      iceServers.push({ urls, username, credential });
    }
    return res.status(200).json({ iceServers, turnAvailable: iceServers.length > 2 });
  } catch (error) {
    console.error('Signals TURN credentials:', error?.message || error);
    return res.status(503).json({ error: 'Configurazione ICE/TURN non disponibile.' });
  }
}
