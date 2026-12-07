const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENTS = new Set(['invite', 'accept', 'reject', 'busy', 'hangup', 'offer', 'answer', 'ice']);

function requireUuid(value, code) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    const error = new TypeError(code);
    error.code = code;
    throw error;
  }
}

function requirePrincipal(principal) {
  if (!principal?.authenticated || !UUID_RE.test(principal.userId || '')) {
    const error = new Error('unauthenticated');
    error.code = 'unauthenticated';
    throw error;
  }
}

/** Short-lived, authenticated WebRTC signaling envelopes. Media never passes through RiverDB. */
export function createRiverDbSignalsCallStore({ pool }) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('riverdb_pool_required');

  return Object.freeze({
    async sendCallSignal(principal, { conversationId, callId, recipientId, eventType, payload = {} }) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      requireUuid(callId, 'invalid_call_id');
      requireUuid(recipientId, 'invalid_recipient_id');
      if (recipientId === principal.userId) throw Object.assign(new TypeError('invalid_recipient_id'), { code: 'invalid_recipient_id' });
      if (!EVENTS.has(eventType)) throw Object.assign(new TypeError('invalid_call_event'), { code: 'invalid_call_event' });
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Buffer.byteLength(JSON.stringify(payload), 'utf8') > 65536) {
        throw Object.assign(new TypeError('invalid_call_payload'), { code: 'invalid_call_payload' });
      }
      const result = await pool.query(
        `INSERT INTO signals.call_signals
          (conversation_id, call_id, sender_id, recipient_id, event_type, payload)
         SELECT c.id, $2, $3, $4, $5, $6::jsonb
           FROM signals.conversations c
          WHERE c.id = $1 AND c.conversation_type = 'direct'
            AND EXISTS (SELECT 1 FROM signals.conversation_members m
                         WHERE m.conversation_id = c.id AND m.user_id = $3 AND m.left_at IS NULL)
            AND EXISTS (SELECT 1 FROM signals.conversation_members m
                         WHERE m.conversation_id = c.id AND m.user_id = $4 AND m.left_at IS NULL)
         RETURNING id, conversation_id, call_id, event_type, created_at, expires_at`,
        [conversationId, callId, principal.userId, recipientId, eventType, JSON.stringify(payload)]
      );
      if (!result.rows[0]) throw Object.assign(new Error('call_conversation_forbidden'), { code: '42501' });
      return result.rows[0];
    },

    async getCallInviteForSender(principal, signalId) {
      requirePrincipal(principal);
      requireUuid(signalId, 'invalid_signal_id');
      const result = await pool.query(
        `SELECT s.id, s.call_id, s.payload->>'kind' AS call_kind,
                recipient.subject AS recipient_subject
           FROM signals.call_signals s
           JOIN identity.external_identities sender
             ON sender.user_id = s.sender_id AND sender.provider = 'supabase'
           JOIN identity.external_identities recipient
             ON recipient.user_id = s.recipient_id AND recipient.provider = 'supabase'
          WHERE s.id = $1 AND s.event_type = 'invite'
            AND s.expires_at > now() AND sender.subject = $2
            AND EXISTS (SELECT 1 FROM signals.conversation_members m
                         WHERE m.conversation_id = s.conversation_id
                           AND m.user_id = s.sender_id AND m.left_at IS NULL)
            AND EXISTS (SELECT 1 FROM signals.conversation_members m
                         WHERE m.conversation_id = s.conversation_id
                           AND m.user_id = s.recipient_id AND m.left_at IS NULL)
          LIMIT 1`,
        [signalId, principal.subject]
      );
      return result.rows[0] || null;
    },

    async getMessagePushRecipientsForSender(principal, messageId) {
      requirePrincipal(principal);
      requireUuid(messageId, 'invalid_message_id');
      const result = await pool.query(
        `SELECT msg.id, msg.conversation_id, recipient.subject AS recipient_subject,
                conversation.conversation_type
           FROM signals.messages msg
           JOIN signals.conversations conversation ON conversation.id = msg.conversation_id
           JOIN identity.external_identities sender
             ON sender.user_id = msg.sender_id AND sender.provider = 'supabase'
           JOIN signals.conversation_members member
             ON member.conversation_id = msg.conversation_id
            AND member.user_id <> msg.sender_id AND member.left_at IS NULL
           JOIN identity.external_identities recipient
             ON recipient.user_id = member.user_id AND recipient.provider = 'supabase'
          WHERE msg.id = $1 AND msg.deleted_at IS NULL
            AND sender.subject = $2
          ORDER BY recipient.subject
        `,
        [messageId, principal.subject]
      );
      return result.rows;
    },

    async listCallSignals(principal, { limit = 50 } = {}) {
      requirePrincipal(principal);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw Object.assign(new TypeError('invalid_limit'), { code: 'invalid_limit' });
      const result = await pool.query(
        `SELECT s.id, s.conversation_id, s.call_id, s.event_type, s.payload,
                s.created_at, s.expires_at, sender.subject AS sender_id
           FROM signals.call_signals s
           JOIN identity.external_identities sender
             ON sender.user_id = s.sender_id AND sender.provider = 'supabase'
          WHERE s.recipient_id = $1 AND s.expires_at > now()
            AND EXISTS (SELECT 1 FROM signals.conversation_members m
                         WHERE m.conversation_id = s.conversation_id
                           AND m.user_id = $1 AND m.left_at IS NULL)
          ORDER BY s.created_at ASC, s.id ASC
          LIMIT $2`,
        [principal.userId, limit]
      );
      return result.rows;
    },

    async deleteCallSignal(principal, signalId) {
      requirePrincipal(principal);
      requireUuid(signalId, 'invalid_signal_id');
      const result = await pool.query(
        `DELETE FROM signals.call_signals
          WHERE id = $1 AND recipient_id = $2
          RETURNING id`,
        [signalId, principal.userId]
      );
      return { deleted: result.rowCount === 1 };
    }
  });
}
