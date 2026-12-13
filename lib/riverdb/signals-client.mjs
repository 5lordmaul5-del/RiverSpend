const ACTIONS = new Set([
  'conversations', 'direct', 'groups', 'members', 'member', 'leave',
  'ownership', 'messages', 'message', 'read', 'read-conversation', 'unread', 'call-signals', 'attachment-upload', 'attachment-url', 'attachment-delete'
]);

function createHttpError(status, payload) {
  const error = new Error(payload?.error || 'RiverDB Signals non disponibile.');
  error.status = status;
  error.code = status === 401 ? 'unauthenticated' : 'riverdb_request_failed';
  return error;
}

/**
 * Browser-safe client for the authenticated RiverDB Signals API.
 * The access token is obtained on demand and is never persisted by this module.
 */
export function createRiverDbSignalsClient({ getAccessToken, fetchImpl = globalThis.fetch } = {}) {
  if (typeof getAccessToken !== 'function') throw new TypeError('signals_access_token_provider_required');
  if (typeof fetchImpl !== 'function') throw new TypeError('signals_fetch_required');

  async function request(action, { method = 'GET', body, query } = {}) {
    if (!ACTIONS.has(action)) throw new TypeError('invalid_riverdb_signals_action');
    const token = await getAccessToken();
    if (typeof token !== 'string' || !token.trim()) {
      throw Object.assign(new Error('Accedi a SpaceSignals per continuare.'), { code: 'unauthenticated', status: 401 });
    }

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    const suffix = params.size ? '?' + params.toString() : '';
    const response = await fetchImpl('/api/riverdb/signals/' + action + suffix, {
      method,
      cache: 'no-store',
      headers: {
        Authorization: 'Bearer ' + token,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw createHttpError(response.status, payload);
    return payload;
  }

  return Object.freeze({
    listConversations: (query) => request('conversations', { query }),
    createDirectConversation: (otherUserId) => request('direct', { method: 'POST', body: { otherUserId } }),
    createGroupConversation: (body) => request('groups', { method: 'POST', body }),
    listMembers: (conversationId) => request('members', { query: { conversationId } }),
    addMembers: (conversationId, memberIds) => request('members', { method: 'POST', body: { conversationId, memberIds } }),
    removeMember: (conversationId, memberId) => request('member', { method: 'DELETE', body: { conversationId, memberId } }),
    changeMemberRole: (conversationId, memberId, role) => request('member', { method: 'PATCH', body: { conversationId, memberId, role } }),
    leaveConversation: (conversationId) => request('leave', { method: 'POST', body: { conversationId } }),
    transferOwnership: (conversationId, newOwnerId) => request('ownership', { method: 'POST', body: { conversationId, newOwnerId } }),
    listMessages: (conversationId, query) => request('messages', { query: { conversationId, ...query } }),
    syncMessages: (conversationId, query) => request('messages', { query: { conversationId, ...query } }),
    sendMessage: (body) => request('messages', { method: 'POST', body }),
    editMessage: (messageId, body) => request('message', { method: 'PATCH', body: { messageId, body } }),
    deleteMessage: (messageId) => request('message', { method: 'DELETE', body: { messageId } }),
    markRead: (messageId) => request('read', { method: 'POST', body: { messageId } }),
    markConversationRead: (conversationId) => request('read-conversation', { method: 'POST', body: { conversationId } }),
    getUnreadCounts: () => request('unread'),
    listCallSignals: (query) => request('call-signals', { query }),
    sendCallSignal: (body) => request('call-signals', { method: 'POST', body }),
    deleteCallSignal: (signalId) => request('call-signals', { method: 'DELETE', body: { signalId } }),
    createAttachmentUpload: (body) => request('attachment-upload', { method: 'POST', body }),
    getAttachmentUrl: (messageId) => request('attachment-url', { method: 'POST', body: { messageId } }),
    deleteAttachmentUpload: (conversationId, path) => request('attachment-delete', { method: 'POST', body: { conversationId, path } })
  });
}
