import { createSignalsAdminClient, getSignalsUser } from '../../../../../lib/signals-lifetime-paypal';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  try {
    const admin = createSignalsAdminClient();
    const { user, error: authError } = await getSignalsUser(admin, req);
    if (!user) return res.status(401).json({ error: authError });
    const purchaseId = String(req.body?.purchaseId || '').trim();
    if (!purchaseId) return res.status(400).json({ error: 'Riferimento acquisto mancante.' });
    const { error } = await admin.from('signals_lifetime_unlocks')
      .update({ status: 'failed', updated_at: new Date().toISOString(), metadata: { cancelled_by_user: true } })
      .eq('id', purchaseId).eq('user_id', user.id).eq('status', 'pending');
    if (error) throw error;
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(502).json({ error: error?.message || 'Impossibile annullare la richiesta.' });
  }
}
