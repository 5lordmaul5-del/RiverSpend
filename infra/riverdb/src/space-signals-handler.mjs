export function createSignalsHandler({ authenticate, getStore, mapError, resolveContact = null }) {
  if (typeof authenticate !== 'function' || typeof getStore !== 'function' || typeof mapError !== 'function' || (resolveContact !== null && typeof resolveContact !== 'function')) {
    throw new TypeError('riverdb_signals_handler_dependencies_required');
  }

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

  return async function handler(req, res) {
    const action = Array.isArray(req.query?.action) ? req.query.action.join('/') : req.query?.action;
    const allowed = { conversations: ['GET'], direct: ['POST'], groups: ['POST'], members: ['GET', 'POST'], member: ['DELETE', 'PATCH'], leave: ['POST'], ownership: ['POST'], messages: ['GET', 'POST'], message: ['PATCH', 'DELETE'], read: ['POST'], 'read-conversation': ['POST'], unread: ['GET'], 'call-signals': ['GET', 'POST', 'DELETE'] };
    if (!allowed[action]) return reply(res, 404, { error: 'Endpoint non trovato.' });
    if (!allowed[action].includes(req.method)) {
      res.setHeader('Allow', allowed[action].join(', '));
      return reply(res, 405, { error: 'Metodo non consentito.' });
    }

    let auth;
    try {
      auth = await authenticate(req);
    } catch {
      return reply(res, 401, { error: 'Sessione RiverSignals non valida.' });
    }
    if (auth.error || !auth.user) return reply(res, 401, { error: auth.error || 'Sessione non valida.' });

    try {
      const store = await getStore();
      // Identity is derived only from the verified server-side auth result.
      const identity = await store.resolveIdentity({ provider: 'supabase', subject: auth.user.id });
      const principal = { authenticated: true, userId: identity.userId, subject: auth.user.id };

      if (action === 'call-signals' && req.method === 'GET') {
        const limit = parseLimit(req.query?.limit);
        if (!limit) return reply(res, 400, { error: 'Limite non valido.' });
        const signals = await store.listCallSignals(principal, { limit });
        return reply(res, 200, { signals });
      }

      if (action === 'call-signals' && req.method === 'POST') {
        const recipientId = resolveContact
          ? await resolveContact({ subject: req.body?.recipientId, requester: auth.user })
          : req.body?.recipientId;
        if (!recipientId) return reply(res, 404, { error: 'Contatto RiverSpend non trovato.' });
        const signal = await store.sendCallSignal(principal, {
          conversationId: req.body?.conversationId,
          callId: req.body?.callId,
          recipientId,
          eventType: req.body?.eventType,
          payload: req.body?.payload || {}
        });
        return reply(res, 201, { signal });
      }

      if (action === 'call-signals' && req.method === 'DELETE') {
        const result = await store.deleteCallSignal(principal, req.body?.signalId);
        return reply(res, 200, result);
      }

      if (action === 'direct') {
        const externalSubject = req.body?.otherUserId;
        const otherUserId = resolveContact
          ? await resolveContact({ subject: externalSubject, requester: auth.user })
          : externalSubject;
        if (!otherUserId) return reply(res, 404, { error: 'Contatto RiverSpend non trovato.' });
        const conversation = await store.createDirectConversation(principal, otherUserId);
        return reply(res, conversation.created ? 201 : 200, { conversation });
      }

      if (action === 'groups') {
        const externalMemberIds = req.body?.memberIds || [];
        if (!Array.isArray(externalMemberIds)) return reply(res, 400, { error: 'Membri non validi.' });
        const memberIds = resolveContact
          ? await Promise.all(externalMemberIds.map((subject) => resolveContact({ subject, requester: auth.user })))
          : externalMemberIds;
        if (memberIds.some((id) => !id)) return reply(res, 404, { error: 'Uno o più contatti RiverSpend non sono disponibili.' });
        const conversation = await store.createGroupConversation(principal, {
          name: req.body?.name,
          memberIds
        });
        return reply(res, 201, { conversation });
      }

      if (action === 'members') {
        const conversationId = typeof req.query?.conversationId === 'string'
          ? req.query.conversationId : req.body?.conversationId;
        if (!conversationId) return reply(res, 400, { error: 'Conversazione non valida.' });
        if (req.method === 'GET') {
          const members = await store.listConversationMembers(principal, conversationId);
          return reply(res, 200, { members });
        }
        const externalMemberIds = req.body?.memberIds || [];
        if (!Array.isArray(externalMemberIds)) return reply(res, 400, { error: 'Membri non validi.' });
        const memberIds = resolveContact
          ? await Promise.all(externalMemberIds.map((subject) => resolveContact({ subject, requester: auth.user })))
          : externalMemberIds;
        if (memberIds.some((id) => !id)) return reply(res, 404, { error: 'Uno o più contatti RiverSpend non sono disponibili.' });
        const result = await store.addConversationMembers(principal, conversationId, memberIds);
        return reply(res, 200, result);
      }

      if (action === 'member' && req.method === 'DELETE') {
        const memberId = resolveContact
          ? await resolveContact({ subject: req.body?.memberId, requester: auth.user })
          : req.body?.memberId;
        if (!memberId) return reply(res, 404, { error: 'Contatto RiverSpend non trovato.' });
        const result = await store.removeConversationMember(principal, req.body?.conversationId, memberId);
        return reply(res, 200, result);
      }

      if (action === 'member' && req.method === 'PATCH') {
        const memberId = resolveContact
          ? await resolveContact({ subject: req.body?.memberId, requester: auth.user })
          : req.body?.memberId;
        if (!memberId) return reply(res, 404, { error: 'Contatto RiverSpend non trovato.' });
        const member = await store.setConversationMemberRole(
          principal, req.body?.conversationId, memberId, req.body?.role
        );
        return reply(res, 200, { member });
      }

      if (action === 'leave') {
        const result = await store.leaveConversation(principal, req.body?.conversationId);
        return reply(res, 200, result);
      }

      if (action === 'ownership') {
        const newOwnerId = resolveContact
          ? await resolveContact({ subject: req.body?.newOwnerId, requester: auth.user })
          : req.body?.newOwnerId;
        if (!newOwnerId) return reply(res, 404, { error: 'Contatto RiverSpend non trovato.' });
        const result = await store.transferConversationOwnership(
          principal, req.body?.conversationId, newOwnerId
        );
        return reply(res, 200, result);
      }

      if (action === 'conversations') {
        const limit = parseLimit(req.query?.limit);
        if (!limit) return reply(res, 400, { error: 'Limite non valido.' });
        const conversations = await store.listConversations(principal, { limit });
        return reply(res, 200, { conversations });
      }

      if (action === 'messages' && req.method === 'GET') {
        const conversationId = typeof req.query?.conversationId === 'string' ? req.query.conversationId : '';
        const before = typeof req.query?.before === 'string' ? req.query.before : null;
        const limit = parseLimit(req.query?.limit);
        if (!conversationId || !limit) return reply(res, 400, { error: 'Conversazione o limite non valido.' });
        const messages = await store.listMessages(principal, conversationId, { limit, before });
        return reply(res, 200, { messages });
      }

      if (action === 'messages' && req.method === 'POST') {
        const message = await store.sendMessage(principal, {
          conversationId: req.body?.conversationId,
          body: req.body?.body,
          messageType: req.body?.messageType || 'text',
          metadata: req.body?.metadata || {},
          clientMessageId: req.body?.clientMessageId || null,
          attachmentPath: req.body?.attachmentPath ?? null,
          attachmentName: req.body?.attachmentName ?? null,
          attachmentMime: req.body?.attachmentMime ?? null,
          attachmentSize: req.body?.attachmentSize ?? null
        });
        return reply(res, 201, { message });
      }

      if (action === 'message' && req.method === 'PATCH') {
        const message = await store.editMessage(principal, req.body?.messageId, req.body?.body);
        return reply(res, 200, { message });
      }

      if (action === 'message' && req.method === 'DELETE') {
        const message = await store.deleteMessage(principal, req.body?.messageId);
        return reply(res, 200, { message });
      }

      if (action === 'read-conversation') {
        const result = await store.markConversationRead(principal, req.body?.conversationId);
        return reply(res, 200, result);
      }

      if (action === 'unread') {
        const unread = await store.getUnreadCounts(principal);
        return reply(res, 200, { unread });
      }

      if (action === 'read') {
        const result = await store.markMessageRead(principal, req.body?.messageId);
        return reply(res, 200, result);
      }
    } catch (error) {
      const mapped = mapError(error);
      if (mapped.status >= 500) console.error('RiverDB SpaceSignals API:', error?.code || error?.name || 'unknown');
      return reply(res, mapped.status, { error: mapped.message });
    }
  };
}
