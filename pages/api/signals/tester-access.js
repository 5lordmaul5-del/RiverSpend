import { createSignalsAdminClient, getSignalsUser } from '../../../lib/signals-lifetime-paypal';

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizePhone(value) {
  return String(value || '').trim().replace(/[\\s()-]/g, '');
}

function configuredAllowlist(name, normalize) {
  return String(process.env[name] || '')
    .split(',')
    .map(normalize)
    .filter(Boolean);
}

function isAllowedIdentity(identity) {
  const emails = configuredAllowlist('SIGNALS_TESTER_EMAILS', normalizeEmail);
  const phones = configuredAllowlist('SIGNALS_TESTER_PHONES', normalizePhone);
  if (!emails.length && !phones.length) return false;

  const email = normalizeEmail(identity?.email);
  const phone = normalizePhone(identity?.phone);
  return Boolean(
    (email && emails.includes(email)) ||
    (phone && phones.includes(phone))
  );
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Vary', 'Authorization');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Metodo non consentito.' });
  }

  try {
    const hasBearer = String(req.headers.authorization || '').startsWith('Bearer ');
    if (hasBearer) {
      const admin = createSignalsAdminClient();
      const { user, error } = await getSignalsUser(admin, req);
      if (error || !user) return res.status(401).json({ ok: false, allowed: false, error: 'Sessione non valida.' });
      if (!isAllowedIdentity(user)) {
        return res.status(403).json({ ok: true, allowed: false, error: 'Questo account non è autorizzato al collaudo SpaceSignals.' });
      }
      return res.status(200).json({ ok: true, allowed: true });
    }

    const email = normalizeEmail(req.body?.email);
    const phone = normalizePhone(req.body?.phone);
    const candidate = email ? { email } : phone ? { phone } : null;
    if (!candidate) return res.status(400).json({ ok: false, allowed: false, error: 'Inserisci email o numero di telefono.' });

    if (!isAllowedIdentity(candidate)) {
      return res.status(403).json({ ok: true, allowed: false, error: 'Questo account non è nella lista degli invitati a SpaceSignals.' });
    }
    return res.status(200).json({ ok: true, allowed: true });
  } catch (error) {
    console.error('SpaceSignals tester access check:', error?.message || error);
    return res.status(503).json({ ok: false, allowed: false, error: 'Verifica accesso temporaneamente non disponibile. Riprova più tardi.' });
  }
}
