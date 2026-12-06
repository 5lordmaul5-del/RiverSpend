import { createSignalsAdminClient, getSignalsUser } from '../../../lib/signals-lifetime-paypal';

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizePhone(value) {
  return String(value || '').trim().replace(/[\s()-]/g, '');
}

async function isAllowedTester(admin, identity) {
  const email = normalizeEmail(identity?.email);
  const phone = normalizePhone(identity?.phone);

  if (email) {
    const { data, error } = await admin
      .from('rs_signals_testers')
      .select('id')
      .eq('enabled', true)
      .eq('email', email)
      .maybeSingle();
    if (error) throw error;
    if (data?.id) return true;
  }

  if (phone) {
    const { data, error } = await admin
      .from('rs_signals_testers')
      .select('id')
      .eq('enabled', true)
      .eq('phone', phone)
      .maybeSingle();
    if (error) throw error;
    if (data?.id) return true;
  }

  return false;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Vary', 'Authorization');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Metodo non consentito.' });
  }

  try {
    const admin = createSignalsAdminClient();
    const { user, error } = await getSignalsUser(admin, req);
    if (error || !user) return res.status(401).json({ ok: false, allowed: false, error: 'Sessione non valida.' });
    if (!await isAllowedTester(admin, user)) {
      return res.status(403).json({ ok: true, allowed: false, error: 'Questo account non è autorizzato al collaudo SpaceSignals.' });
    }
    return res.status(200).json({ ok: true, allowed: true });
  } catch (error) {
    console.error('SpaceSignals tester access check:', error?.message || error);
    return res.status(503).json({ ok: false, allowed: false, error: 'Verifica accesso temporaneamente non disponibile. Riprova più tardi.' });
  }
}
