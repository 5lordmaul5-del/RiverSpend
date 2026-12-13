const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createRiverDbCallPushHandler({ createAdminClient, getUser, getStore, configurePush, dispatch }) {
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

      const signalId = req.body?.id;
      if (typeof signalId !== 'string' || !UUID.test(signalId)) {
        return res.status(400).json({ error: 'Invito chiamata non valido.' });
      }

      const store = await getStore();
      const identity = await store.resolveIdentity({ provider: 'supabase', subject: user.id });
      if (!identity?.userId) return res.status(404).json({ error: 'Identita RiverDB non trovata.' });
      const invite = await store.getCallInviteForSender(
        { authenticated: true, userId: identity.userId, subject: user.id },
        signalId
      );
      if (!invite) return res.status(404).json({ error: 'Invito chiamata non trovato.' });

      configurePush();
      const result = await dispatch({ admin, invite });
      return res.status(200).json({ ok: true, ...result });
    } catch (error) {
      console.error('RiverDB call push dispatch:', error?.code || error?.message || 'unknown');
      return res.status(503).json({ error: 'Invio notifica chiamata non disponibile.' });
    }
  };
}
