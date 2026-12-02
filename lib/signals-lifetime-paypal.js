import { createClient } from '@supabase/supabase-js';

export function createSignalsAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) throw new Error('Configurazione server RiverSpend mancante.');
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function readBearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

export async function getSignalsUser(admin, req) {
  const token = readBearerToken(req);
  if (!token) return { user: null, error: 'Sessione RiverSpend mancante.' };
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return { user: null, error: 'Sessione RiverSpend non valida.' };
  return { user: data.user, error: null };
}

export function getSignalsPayPalConfig() {
  const enabled = process.env.SIGNALS_LIFETIME_PAYMENTS_ENABLED === 'true';
  const mode = String(process.env.PAYPAL_MODE || '').toLowerCase();
  const liveAllowed = process.env.SIGNALS_LIFETIME_LIVE_ENABLED === 'true';
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  const modeValid = mode === 'sandbox' || mode === 'live';
  return {
    enabled: enabled && modeValid && Boolean(clientId && clientSecret) && (mode !== 'live' || liveAllowed),
    mode,
    clientId,
    clientSecret,
    baseUrl: mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
    reason: !enabled
      ? 'Pagamenti Signals non ancora attivati dal gestore.'
      : !modeValid
        ? 'Modalità PayPal non configurata.'
        : !clientId || !clientSecret
          ? 'Credenziali PayPal server mancanti.'
          : mode === 'live' && !liveAllowed
            ? 'Gli incassi reali Signals richiedono l’abilitazione esplicita.'
            : null
  };
}

export async function paypalAccessToken(config) {
  const basic = Buffer.from(config.clientId + ':' + config.clientSecret).toString('base64');
  const response = await fetch(config.baseUrl + '/v1/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + basic,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.message || 'Autenticazione PayPal non riuscita.');
  }
  return payload.access_token;
}

export async function paypalRequest(config, accessToken, path, options = {}) {
  const headers = {
    Authorization: 'Bearer ' + accessToken,
    'Content-Type': 'application/json',
    ...(options.requestId ? { 'PayPal-Request-Id': options.requestId } : {})
  };
  const response = await fetch(config.baseUrl + path, {
    method: options.method || 'GET',
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || payload.details?.[0]?.description || 'Richiesta PayPal non riuscita.');
    error.status = response.status;
    error.details = payload;
    throw error;
  }
  return payload;
}

export function findPayPalApprovalUrl(order) {
  return (order?.links || []).find((link) => link.rel === 'approve')?.href || null;
}

export function findPayPalCapture(order) {
  for (const unit of order?.purchase_units || []) {
    const captures = unit?.payments?.captures || [];
    const completed = captures.find((capture) => capture?.status === 'COMPLETED');
    if (completed) return { capture: completed, unit };
  }
  return null;
}
