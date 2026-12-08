import { createSignalsAdminClient, getSignalsUser } from '../../../lib/signals-lifetime-paypal';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const admin = createSignalsAdminClient();
    const { user, error } = await getSignalsUser(admin, req);
    if (error || !user) return res.status(401).json({ error: error || 'Sessione non valida.' });
    const roomId = String(req.body?.roomId || '');
    const action = req.body?.action === 'start' ? 'start' : 'end';
    if (!/^[0-9a-f-]{36}$/i.test(roomId)) return res.status(400).json({ error: 'Sala non valida.' });
    const { data: room, error: roomError } = await admin.from('rs_scrollchat_live_rooms').select('id,host_id,status').eq('id', roomId).maybeSingle();
    if (roomError || !room) return res.status(404).json({ error: 'Sala non disponibile.' });
    if (room.host_id !== user.id) return res.status(403).json({ error: 'Solo il creatore può gestire la diretta.' });
    const update = action === 'start'
      ? { status: 'live', closed_at: null }
      : { status: 'closed', closed_at: new Date().toISOString() };
    const { error: updateError } = await admin.from('rs_scrollchat_live_rooms').update(update).eq('id', roomId).eq('host_id', user.id);
    if (updateError) return res.status(503).json({ error: 'Aggiornamento stato diretta non riuscito.' });
    return res.status(200).json({ ok: true, status: update.status });
  } catch (error) {
    console.error('ScrollChat Live lifecycle:', error?.message || error);
    return res.status(503).json({ error: 'Gestione diretta non disponibile.' });
  }
}
