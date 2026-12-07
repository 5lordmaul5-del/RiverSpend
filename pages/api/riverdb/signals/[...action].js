import {
  authenticateSignalsRequest,
  getSignalsRiverDbStore,
  mapRiverDbError
} from '../../../../lib/riverdb/signals-runtime.mjs';

function reply(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Authorization');
  return res.status(status).json(body);
}

function parseLimit(value) {
  if (value === undefined) return 50;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 100 ? parsed : null;
}

export default async function handler(req, res) {
  const action = Array.isArray(req.query.action) ? req.query.action.join('/') : req.query.action;
  const allowed = {
    conversations: ['GET'],
    messages: ['GET', 'POST'],
    read: ['POST']
  };
  if (!allowed[action]) return reply(res, 404, { error: 'Endpoint non trovato.' });
  if (!allowed[action].includes(req.method)) {
    res.setHeader('Allow', allowed[action].join(', '));
    return reply(res, 405, { error: 'Metodo non consentito.' });
  }

  const auth = await authenticateSignalsRequest(req);
  if (auth.error || !auth.user) return reply(res, 401, { error: auth.error || 'Sessione non valida.' });

  try {
    const store = await getSignalsRiverDbStore();
    // Never accept a RiverDB user ID or authenticated flag from the browser.
    // The external subject comes only from the verified Supabase auth response.
    const identity = await store.resolveIdentity({ provider: 'supabase', subject: auth.user.id });
    const principal = { authenticated: true, userId: identity.userId };

    if (action === 'conversations') {
      const limit = parseLimit(req.query.limit);
      if (!limit) return reply(res, 400, { error: 'Limite non valido.' });
      const conversations = await store.listConversations(principal, { limit });
      return reply(res, 200, { conversations });
    }

    if (action === 'messages' && req.method === 'GET') {
      const conversationId = typeof req.query.conversationId === 'string' ? req.query.conversationId : '';
      const before = typeof req.query.before === 'string' ? req.query.before : null;
      const limit = parseLimit(req.query.limit);
      if (!conversationId || !limit) return reply(res, 400, { error: 'Conversazione o limite non valido.' });
      const messages = await store.listMessages(principal, conversationId, { limit, before });
      return reply(res, 200, { messages });
    }

    if (action === 'messages' && req.method === 'POST') {
      const message = await store.sendMessage(principal, {
        conversationId: req.body?.conversationId,
        body: req.body?.body,
        messageType: req.body?.messageType || 'text',
        metadata: req.body?.metadata || {}
      });
      return reply(res, 201, { message });
    }

    if (action === 'read') {
      const messageId = req.body?.messageId;
      const result = await store.markMessageRead(principal, messageId);
      return reply(res, 200, result);
    }
  } catch (error) {
    const mapped = mapRiverDbError(error);
    if (mapped.status >= 500) console.error('RiverDB SpaceSignals API:', error?.code || error?.name || 'unknown');
    return reply(res, mapped.status, { error: mapped.message });
  }
}
