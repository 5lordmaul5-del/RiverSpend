/**
 * SpaceSignals -> RiverDB adapter (server-side only).
 *
 * Accepts a node-postgres compatible Pool by dependency injection. This keeps
 * the module testable without opening a production connection or exposing DB
 * credentials to the browser. The caller must authenticate the Supabase token
 * first and pass only the verified auth subject to resolveIdentity().
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROVIDER_RE = /^[a-z][a-z0-9_-]{1,31}$/;

function requirePool(pool) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('riverdb_pool_required');
  }
}

function requireUuid(value, code = 'invalid_id') {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    const error = new TypeError(code);
    error.code = code;
    throw error;
  }
  return value;
}

function requirePrincipal(principal) {
  if (!principal?.authenticated || !principal.userId) {
    const error = new Error('unauthenticated');
    error.code = 'unauthenticated';
    throw error;
  }
  requireUuid(principal.userId, 'invalid_principal');
}

async function transaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

export function createRiverDbSignalsStore({ pool }) {
  requirePool(pool);

  return Object.freeze({
    async resolveIdentity({ provider = 'supabase', subject }) {
      if (typeof provider !== 'string' || !PROVIDER_RE.test(provider)) {
        throw new TypeError('invalid_identity_provider');
      }
      if (typeof subject !== 'string' || !subject.trim() || subject.length > 255) {
        throw new TypeError('invalid_identity_subject');
      }
      return transaction(pool, async (db) => {
        const existing = await db.query(
          'SELECT user_id FROM identity.external_identities WHERE provider = $1 AND subject = $2',
          [provider, subject]
        );
        if (existing.rows[0]) return { userId: existing.rows[0].user_id, created: false };

        const user = await db.query(
          "INSERT INTO identity.users DEFAULT VALUES RETURNING id"
        );
        const candidateUserId = user.rows[0].id;
        const linked = await db.query(
          `INSERT INTO identity.external_identities (user_id, provider, subject)
           VALUES ($1, $2, $3)
           ON CONFLICT (provider, subject) DO NOTHING
           RETURNING user_id`,
          [candidateUserId, provider, subject]
        );
        if (linked.rows[0]) return { userId: linked.rows[0].user_id, created: true };

        // Another request won the unique provider/subject race. Remove the
        // unused candidate and return the identity that was just committed.
        await db.query('DELETE FROM identity.users WHERE id = $1', [candidateUserId]);
        const raced = await db.query(
          'SELECT user_id FROM identity.external_identities WHERE provider = $1 AND subject = $2',
          [provider, subject]
        );
        if (!raced.rows[0]) {
          const error = new Error('identity_resolution_conflict');
          error.code = 'identity_resolution_conflict';
          throw error;
        }
        return { userId: raced.rows[0].user_id, created: false };
      });
    },

    async listConversations(principal, { limit = 50 } = {}) {
      requirePrincipal(principal);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('invalid_limit');
      }
      const result = await pool.query(
        `SELECT c.id, c.conversation_type, c.group_name, c.created_by,
                c.created_at, c.updated_at, m.member_role
           FROM signals.conversations c
           JOIN signals.conversation_members m ON m.conversation_id = c.id
          WHERE m.user_id = $1 AND m.left_at IS NULL
          ORDER BY c.updated_at DESC, c.id DESC
          LIMIT $2`,
        [principal.userId, limit]
      );
      return result.rows;
    },

    async listMessages(principal, conversationId, { limit = 50, before = null } = {}) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('invalid_limit');
      }
      if (before !== null) requireUuid(before, 'invalid_cursor');
      const result = await pool.query(
        `SELECT msg.id, msg.conversation_id, msg.sender_id, msg.body,
                msg.message_type, msg.attachment_path, msg.attachment_name,
                msg.attachment_mime, msg.attachment_size, msg.metadata,
                msg.created_at, msg.edited_at, msg.deleted_at
           FROM signals.messages msg
          WHERE msg.conversation_id = $1
            AND EXISTS (
              SELECT 1 FROM signals.conversation_members cm
               WHERE cm.conversation_id = msg.conversation_id
                 AND cm.user_id = $2 AND cm.left_at IS NULL
            )
            AND ($3::uuid IS NULL OR EXISTS (
              SELECT 1
                FROM signals.messages cursor_msg
               WHERE cursor_msg.id = $3
                 AND cursor_msg.conversation_id = msg.conversation_id
                 AND (msg.created_at, msg.id) <
                     (cursor_msg.created_at, cursor_msg.id)
            ))
          ORDER BY msg.created_at DESC, msg.id DESC
          LIMIT $4`,
        [conversationId, principal.userId, before, limit]
      );
      return result.rows;
    },

    async sendMessage(principal, { conversationId, body, messageType = 'text', metadata = {} }) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      if (typeof body !== 'string' || !body.trim() || body.length > 100000) {
        throw new TypeError('invalid_message_body');
      }
      if (typeof messageType !== 'string' || messageType.length > 40) {
        throw new TypeError('invalid_message_type');
      }
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
        throw new TypeError('invalid_message_metadata');
      }
      const result = await pool.query(
        `INSERT INTO signals.messages
          (conversation_id, sender_id, body, message_type, metadata)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING id, conversation_id, sender_id, body, message_type,
                   metadata, created_at`,
        [conversationId, principal.userId, body.trim(), messageType, JSON.stringify(metadata)]
      );
      return result.rows[0];
    },

    async markMessageRead(principal, messageId) {
      requirePrincipal(principal);
      requireUuid(messageId, 'invalid_message_id');
      const result = await pool.query(
        `INSERT INTO signals.message_reads (message_id, user_id)
         SELECT msg.id, $2
           FROM signals.messages msg
          WHERE msg.id = $1 AND msg.sender_id <> $2
            AND EXISTS (
              SELECT 1 FROM signals.conversation_members cm
               WHERE cm.conversation_id = msg.conversation_id
                 AND cm.user_id = $2 AND cm.left_at IS NULL
            )
         ON CONFLICT (message_id, user_id) DO NOTHING
         RETURNING message_id, user_id, read_at`,
        [messageId, principal.userId]
      );
      return { marked: result.rows.length === 1, receipt: result.rows[0] || null };
    }
  });
}
