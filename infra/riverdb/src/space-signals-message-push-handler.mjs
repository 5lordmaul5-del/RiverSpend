const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createRiverDbMessagePushHandler({ createAdminClient, getUser, getStore, configurePush, dispatch }) {
  for (const [name, value] of Object.entries({ createAdminClient, getUser, getStore, configurePush, dispatch })) {
    if (typeof value !== 'function') throw new TypeError(name + '_required');
  }

  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Metodo non consentito.' });
    }
    try {
      const admin = createAdminClient();
      const { user, error } = await getUser(admin, req);
      if (error || !user) return res.status(401).json({ error: error || 'Sessione non valida.' });

      const messageId = req.body?.id;
      if (typeof messageId !== 'string' || !UUID.test(messageId)) {
        return res.status(400).json({ error: 'Messaggio non valido.' });
      }
      const store = await getStore();
      const identity = await store.resolveIdentity({ provider: 'supabase', subject: user.id });
      if (!identity?.userId) return res.status(404).json({ error: 'Identita RiverDB non trovata.' });
      const recipients = await store.getMessagePushRecipientsForSender(
        { authenticated: true, userId: identity.userId, subject: user.id },
        messageId
      );
      if (!Array.isArray(recipients) || !recipients.length) {
        return res.status(200).json({ ok: true, sent: 0, removed: 0, duplicate: 0 });
      }

      configurePush();
      const uniqueRecipients = [...new Map(recipients.map(item => [item.recipient_subject, item])).values()];
      const totals = await Promise.all(uniqueRecipients.map(message => dispatch({ admin, message })));
      return res.status(200).json({
        ok: true,
        sent: totals.reduce((sum, item) => sum + (item.sent || 0), 0),
        removed: totals.reduce((sum, item) => sum + (item.removed || 0), 0),
        duplicate: totals.reduce((sum, item) => sum + (item.duplicate || 0), 0)
      });
    } catch (error) {
      console.error('RiverDB message push dispatch:', error?.code || error?.message || 'unknown');
      return res.status(503).json({ error: 'Invio notifica messaggio non disponibile.' });
    }
  };
}
