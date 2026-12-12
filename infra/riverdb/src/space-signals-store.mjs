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
                c.created_at, c.updated_at, m.member_role,
                last_message.created_at AS last_message_at,
                last_message.body AS last_message_body,
                last_message.message_type AS last_message_type,
                last_message.attachment_name AS last_message_attachment_name,
                last_message.deleted_at AS last_message_deleted_at,
                last_message.sender_external_subject AS last_message_sender_id,
                low_identity.subject AS participant_one,
                high_identity.subject AS participant_two,
                CASE WHEN c.direct_user_low = $1 THEN high_identity.subject
                     WHEN c.direct_user_high = $1 THEN low_identity.subject
                     ELSE NULL END AS other_user_id
           FROM signals.conversations c
           JOIN signals.conversation_members m ON m.conversation_id = c.id
           LEFT JOIN LATERAL (
             SELECT msg.created_at,
                    msg.body,
                    msg.message_type,
                    msg.attachment_name,
                    msg.deleted_at,
                    sender_identity.subject AS sender_external_subject
               FROM signals.messages msg
               LEFT JOIN identity.external_identities sender_identity
                 ON sender_identity.user_id = msg.sender_id AND sender_identity.provider = 'supabase'
              WHERE msg.conversation_id = c.id
              ORDER BY msg.created_at DESC, msg.id DESC LIMIT 1
           ) last_message ON true
           LEFT JOIN identity.external_identities low_identity
             ON low_identity.user_id = c.direct_user_low AND low_identity.provider = 'supabase'
           LEFT JOIN identity.external_identities high_identity
             ON high_identity.user_id = c.direct_user_high AND high_identity.provider = 'supabase'
          WHERE m.user_id = $1 AND m.left_at IS NULL
          ORDER BY COALESCE(last_message.created_at, c.updated_at) DESC, c.id DESC
          LIMIT $2`,
        [principal.userId, limit]
      );
      return result.rows;
    },

    async createDirectConversation(principal, otherUserId) {
      requirePrincipal(principal);
      requireUuid(otherUserId, 'invalid_member_id');
      if (otherUserId === principal.userId) throw Object.assign(new TypeError('cannot_create_self_conversation'), { code: '23514' });
      const [low, high] = [principal.userId, otherUserId].sort();
      return transaction(pool, async (db) => {
        const created = await db.query(
          `INSERT INTO signals.conversations
             (conversation_type, created_by, direct_user_low, direct_user_high)
           VALUES ('direct', $1, $2, $3)
           ON CONFLICT (direct_user_low, direct_user_high)
             WHERE conversation_type = 'direct'
               AND direct_user_low IS NOT NULL AND direct_user_high IS NOT NULL
           DO NOTHING
           RETURNING id, conversation_type, group_name, created_by, created_at, updated_at`,
          [principal.userId, low, high]
        );
        if (created.rows[0]) {
          const conversation = created.rows[0];
          await db.query(
            `INSERT INTO signals.conversation_members (conversation_id, user_id, member_role)
             VALUES ($1, $2, 'owner'), ($1, $3, 'member')`,
            [conversation.id, principal.userId, otherUserId]
          );
          return { ...conversation, created: true };
        }
        const existing = await db.query(
          `SELECT id, conversation_type, group_name, created_by, created_at, updated_at
             FROM signals.conversations
            WHERE direct_user_low = $1 AND direct_user_high = $2
            FOR UPDATE`,
          [low, high]
        );
        if (!existing.rows[0]) throw Object.assign(new Error('direct_conversation_conflict'), { code: '40001' });
        await db.query(
          `INSERT INTO signals.conversation_members (conversation_id, user_id, member_role)
           VALUES ($1, $2, 'member')
           ON CONFLICT (conversation_id, user_id) DO UPDATE
             SET joined_at = CASE WHEN signals.conversation_members.left_at IS NOT NULL THEN now()
                                  ELSE signals.conversation_members.joined_at END,
                 left_at = NULL`,
          [existing.rows[0].id, principal.userId]
        );
        const membership = await db.query(
          'SELECT member_role FROM signals.conversation_members WHERE conversation_id = $1 AND user_id = $2',
          [existing.rows[0].id, principal.userId]
        );
        return { ...existing.rows[0], member_role: membership.rows[0]?.member_role, created: false };
      });
    },

    async createGroupConversation(principal, { name, memberIds = [] } = {}) {
      requirePrincipal(principal);
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
        throw new TypeError('invalid_group_name');
      }
      if (!Array.isArray(memberIds) || memberIds.length > 99) throw new TypeError('invalid_member_ids');
      const uniqueIds = [...new Set(memberIds.map((id) => requireUuid(id, 'invalid_member_id')))]
        .filter((id) => id !== principal.userId);
      return transaction(pool, async (db) => {
        if (uniqueIds.length) {
          const found = await db.query(
            'SELECT id FROM identity.users WHERE id = ANY($1::uuid[]) AND status = \'active\'',
            [uniqueIds]
          );
          if (found.rows.length !== uniqueIds.length) throw Object.assign(new Error('group_member_not_found'), { code: '23503' });
        }
        const inserted = await db.query(
          `INSERT INTO signals.conversations (conversation_type, group_name, created_by)
           VALUES ('group', $1, $2)
           RETURNING id, conversation_type, group_name, created_by, created_at, updated_at`,
          [name.trim(), principal.userId]
        );
        const conversation = inserted.rows[0];
        await db.query(
          `INSERT INTO signals.conversation_members (conversation_id, user_id, member_role)
           VALUES ($1, $2, 'owner')`,
          [conversation.id, principal.userId]
        );
        if (uniqueIds.length) {
          await db.query(
            `INSERT INTO signals.conversation_members (conversation_id, user_id, member_role)
             SELECT $1, member_id, 'member' FROM unnest($2::uuid[]) AS member_id`,
            [conversation.id, uniqueIds]
          );
        }
        return { ...conversation, created: true, member_count: uniqueIds.length + 1 };
      });
    },

    async listConversationMembers(principal, conversationId) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      const result = await pool.query(
        `SELECT cm.user_id AS riverdb_user_id,
                COALESCE(external_identity.subject, cm.user_id::text) AS user_id,
                external_identity.subject AS external_subject,
                cm.member_role, cm.joined_at, cm.left_at
           FROM signals.conversation_members cm
           LEFT JOIN identity.external_identities external_identity
             ON external_identity.user_id = cm.user_id AND external_identity.provider = 'supabase'
          WHERE cm.conversation_id = $1
            AND EXISTS (SELECT 1 FROM signals.conversation_members me
                         WHERE me.conversation_id = cm.conversation_id
                           AND me.user_id = $2 AND me.left_at IS NULL)
          ORDER BY cm.left_at NULLS FIRST, cm.joined_at, cm.user_id`,
        [conversationId, principal.userId]
      );
      return result.rows;
    },

    async addConversationMembers(principal, conversationId, memberIds = []) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      if (!Array.isArray(memberIds) || memberIds.length < 1 || memberIds.length > 99) throw new TypeError('invalid_member_ids');
      const uniqueIds = [...new Set(memberIds.map((id) => requireUuid(id, 'invalid_member_id')))]
        .filter((id) => id !== principal.userId);
      return transaction(pool, async (db) => {
        const conversation = await db.query(
          'SELECT conversation_type FROM signals.conversations WHERE id = $1 FOR UPDATE',
          [conversationId]
        );
        if (!conversation.rows[0]) throw Object.assign(new Error('conversation_not_found'), { code: '23503' });
        if (conversation.rows[0].conversation_type !== 'group') throw Object.assign(new Error('group_only_operation'), { code: '23514' });
        const actor = await db.query(
          `SELECT member_role FROM signals.conversation_members
            WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL FOR UPDATE`,
          [conversationId, principal.userId]
        );
        if (!['owner', 'admin'].includes(actor.rows[0]?.member_role)) throw Object.assign(new Error('conversation_forbidden'), { code: '42501' });
        if (!uniqueIds.length) return { added: 0 };
        const found = await db.query(
          'SELECT id FROM identity.users WHERE id = ANY($1::uuid[]) AND status = \'active\'',
          [uniqueIds]
        );
        if (found.rows.length !== uniqueIds.length) throw Object.assign(new Error('group_member_not_found'), { code: '23503' });
        const result = await db.query(
          `INSERT INTO signals.conversation_members (conversation_id, user_id, member_role, joined_at, left_at)
           SELECT $1, member_id, 'member', now(), NULL FROM unnest($2::uuid[]) AS member_id
           ON CONFLICT (conversation_id, user_id) DO UPDATE
             SET member_role = CASE WHEN signals.conversation_members.member_role = 'owner' THEN 'owner' ELSE 'member' END,
                 joined_at = now(), left_at = NULL
           WHERE signals.conversation_members.left_at IS NOT NULL
           RETURNING user_id`,
          [conversationId, uniqueIds]
        );
        await db.query('UPDATE signals.conversations SET updated_at = now() WHERE id = $1', [conversationId]);
        return { added: result.rows.length };
      });
    },

    async removeConversationMember(principal, conversationId, memberId) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      requireUuid(memberId, 'invalid_member_id');
      return transaction(pool, async (db) => {
        const conversation = await db.query(
          'SELECT conversation_type FROM signals.conversations WHERE id = $1 FOR UPDATE',
          [conversationId]
        );
        if (!conversation.rows[0]) throw Object.assign(new Error('conversation_not_found'), { code: '23503' });
        if (conversation.rows[0].conversation_type !== 'group') throw Object.assign(new Error('group_only_operation'), { code: '23514' });
        const actor = await db.query(
          `SELECT member_role FROM signals.conversation_members
            WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL FOR UPDATE`,
          [conversationId, principal.userId]
        );
        const target = await db.query(
          `SELECT member_role FROM signals.conversation_members
            WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL FOR UPDATE`,
          [conversationId, memberId]
        );
        if (!['owner', 'admin'].includes(actor.rows[0]?.member_role)) throw Object.assign(new Error('conversation_forbidden'), { code: '42501' });
        if (!target.rows[0]) return { removed: false };
        if (target.rows[0].member_role === 'owner') throw Object.assign(new Error('cannot_remove_owner'), { code: '23514' });
        if (actor.rows[0].member_role !== 'owner' && target.rows[0].member_role === 'admin') {
          throw Object.assign(new Error('conversation_forbidden'), { code: '42501' });
        }
        await db.query(
          'UPDATE signals.conversation_members SET left_at = now() WHERE conversation_id = $1 AND user_id = $2',
          [conversationId, memberId]
        );
        await db.query('UPDATE signals.conversations SET updated_at = now() WHERE id = $1', [conversationId]);
        return { removed: true };
      });
    },

    async setConversationMemberRole(principal, conversationId, memberId, role) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      requireUuid(memberId, 'invalid_member_id');
      if (!['admin', 'member'].includes(role)) throw new TypeError('invalid_member_role');
      return transaction(pool, async (db) => {
        await db.query('SELECT id FROM signals.conversations WHERE id = $1 AND conversation_type = \'group\' FOR UPDATE', [conversationId]);
        const actor = await db.query(
          `SELECT member_role FROM signals.conversation_members
            WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL FOR UPDATE`,
          [conversationId, principal.userId]
        );
        if (actor.rows[0]?.member_role !== 'owner') throw Object.assign(new Error('conversation_forbidden'), { code: '42501' });
        const target = await db.query(
          `UPDATE signals.conversation_members SET member_role = $3
            WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL
              AND member_role <> 'owner' RETURNING user_id, member_role`,
          [conversationId, memberId, role]
        );
        if (!target.rows[0]) throw Object.assign(new Error('conversation_member_not_found'), { code: '23503' });
        await db.query('UPDATE signals.conversations SET updated_at = now() WHERE id = $1', [conversationId]);
        return target.rows[0];
      });
    },

    async transferConversationOwnership(principal, conversationId, newOwnerId) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      requireUuid(newOwnerId, 'invalid_member_id');
      if (newOwnerId === principal.userId) throw new TypeError('invalid_new_owner');
      return transaction(pool, async (db) => {
        await db.query('SELECT id FROM signals.conversations WHERE id = $1 AND conversation_type = \'group\' FOR UPDATE', [conversationId]);
        const owner = await db.query(
          `SELECT user_id FROM signals.conversation_members
            WHERE conversation_id = $1 AND user_id = $2 AND member_role = 'owner' AND left_at IS NULL FOR UPDATE`,
          [conversationId, principal.userId]
        );
        if (!owner.rows[0]) throw Object.assign(new Error('conversation_forbidden'), { code: '42501' });
        const successor = await db.query(
          `SELECT user_id FROM signals.conversation_members
            WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL FOR UPDATE`,
          [conversationId, newOwnerId]
        );
        if (!successor.rows[0]) throw Object.assign(new Error('conversation_member_not_found'), { code: '23503' });
        await db.query(
          `UPDATE signals.conversation_members SET member_role = 'admin'
            WHERE conversation_id = $1 AND user_id = $2`,
          [conversationId, principal.userId]
        );
        await db.query(
          `UPDATE signals.conversation_members SET member_role = 'owner'
            WHERE conversation_id = $1 AND user_id = $2`,
          [conversationId, newOwnerId]
        );
        await db.query('UPDATE signals.conversations SET updated_at = now() WHERE id = $1', [conversationId]);
        return { owner_id: newOwnerId, previous_owner_id: principal.userId };
      });
    },

    async leaveConversation(principal, conversationId) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      return transaction(pool, async (db) => {
        const conversation = await db.query(
          'SELECT conversation_type FROM signals.conversations WHERE id = $1 FOR UPDATE',
          [conversationId]
        );
        if (!conversation.rows[0]) return { left: false };
        const member = await db.query(
          `SELECT member_role FROM signals.conversation_members
            WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL FOR UPDATE`,
          [conversationId, principal.userId]
        );
        if (!member.rows[0]) return { left: false };
        if (conversation.rows[0].conversation_type === 'direct') {
          await db.query(
            'UPDATE signals.conversation_members SET left_at = now() WHERE conversation_id = $1 AND user_id = $2',
            [conversationId, principal.userId]
          );
        } else {
          if (member.rows[0].member_role === 'owner') throw Object.assign(new Error('owner_must_transfer_before_leaving'), { code: '23514' });
          await db.query(
            'UPDATE signals.conversation_members SET left_at = now() WHERE conversation_id = $1 AND user_id = $2',
            [conversationId, principal.userId]
          );
        }
        await db.query('UPDATE signals.conversations SET updated_at = now() WHERE id = $1', [conversationId]);
        return { left: true };
      });
    },

    async listMessages(principal, conversationId, { limit = 50, before = null } = {}) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('invalid_limit');
      }
      if (before !== null) requireUuid(before, 'invalid_cursor');
      const result = await pool.query(
        `SELECT msg.id, msg.conversation_id, msg.sender_id,
                sender_identity.subject AS sender_external_subject, msg.body,
                msg.message_type, msg.attachment_path, msg.attachment_name,
                msg.attachment_mime, msg.attachment_size, msg.metadata,
                msg.created_at, msg.edited_at, msg.deleted_at, read_receipt.read_at
           FROM signals.messages msg
           LEFT JOIN identity.external_identities sender_identity
             ON sender_identity.user_id = msg.sender_id AND sender_identity.provider = 'supabase'
           LEFT JOIN signals.message_reads read_receipt
             ON read_receipt.message_id = msg.id AND read_receipt.user_id = $2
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

    async syncMessages(principal, conversationId, { since = null, limit = 500 } = {}) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new TypeError('invalid_limit');
      if (since !== null && (typeof since !== 'string' || !Number.isFinite(Date.parse(since)))) {
        throw new TypeError('invalid_sync_cursor');
      }

      // Keep a two-minute overlap to recover commits that completed late while
      // the client was offline. The client merges by message UUID, so replay is safe.
      const serverClock = await pool.query('SELECT now() AS server_time');
      const serverTime = serverClock.rows[0]?.server_time || new Date().toISOString();
      const effectiveSince = since
        ? new Date(Date.parse(since) - 120000).toISOString()
        : new Date(Date.parse(serverTime) - 120000).toISOString();
      const result = await pool.query(
        `SELECT msg.id, msg.conversation_id, msg.sender_id,
                sender_identity.subject AS sender_external_subject, msg.body,
                msg.message_type, msg.attachment_path, msg.attachment_name,
                msg.attachment_mime, msg.attachment_size, msg.metadata,
                msg.created_at, msg.edited_at, msg.deleted_at, read_receipt.read_at
           FROM signals.messages msg
           LEFT JOIN identity.external_identities sender_identity
             ON sender_identity.user_id = msg.sender_id AND sender_identity.provider = 'supabase'
           LEFT JOIN signals.message_reads read_receipt
             ON read_receipt.message_id = msg.id AND read_receipt.user_id = $2
          WHERE msg.conversation_id = $1
            AND EXISTS (
              SELECT 1 FROM signals.conversation_members cm
               WHERE cm.conversation_id = msg.conversation_id
                 AND cm.user_id = $2 AND cm.left_at IS NULL
            )
            AND (
              msg.created_at >= $3::timestamptz
              OR msg.edited_at >= $3::timestamptz
              OR msg.deleted_at >= $3::timestamptz
              OR read_receipt.read_at >= $3::timestamptz
            )
          ORDER BY msg.created_at ASC, msg.id ASC
          LIMIT $4`,
        [conversationId, principal.userId, effectiveSince, limit]
      );
      return { messages: result.rows, serverTime };
    },

    async isActiveConversationMember(principal, conversationId) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      const result = await pool.query(
        `SELECT 1 FROM signals.conversation_members
          WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL
          LIMIT 1`,
        [conversationId, principal.userId]
      );
      return result.rows.length === 1;
    },

    async getMessageAttachment(principal, messageId) {
      requirePrincipal(principal);
      requireUuid(messageId, 'invalid_message_id');
      const result = await pool.query(
        `SELECT msg.id, msg.conversation_id, msg.sender_id, msg.attachment_path
           FROM signals.messages msg
          WHERE msg.id = $1 AND msg.deleted_at IS NULL
            AND msg.attachment_path IS NOT NULL
            AND EXISTS (SELECT 1 FROM signals.conversation_members cm
                         WHERE cm.conversation_id = msg.conversation_id
                           AND cm.user_id = $2 AND cm.left_at IS NULL)
          LIMIT 1`,
        [messageId, principal.userId]
      );
      return result.rows[0] || null;
    },

    async sendMessage(principal, {
      conversationId, body, messageType = 'text', metadata = {}, clientMessageId = null,
      attachmentPath = null, attachmentName = null, attachmentMime = null, attachmentSize = null
    }) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      const hasAttachment = attachmentPath !== null;
      if (typeof body !== 'string' || (!body.trim() && !hasAttachment) || body.length > 100000) {
        throw new TypeError('invalid_message_body');
      }
      if (!['text', 'image', 'video', 'audio', 'file', 'sticker'].includes(messageType)) {
        throw new TypeError('invalid_message_type');
      }
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw new TypeError('invalid_message_metadata');
      if (clientMessageId !== null) requireUuid(clientMessageId, 'invalid_client_message_id');
      if (hasAttachment) {
        const expectedPrefix = conversationId + '/' + (principal.subject || '') + '/';
        if (!principal.subject || typeof attachmentPath !== 'string' ||
            attachmentPath.length > 1024 || !attachmentPath.startsWith(expectedPrefix) ||
            attachmentPath.split('/').some((segment) => segment === '..' || segment === '.') || attachmentPath.includes('\\') ||
            /[\x00-\x1f\x7f]/.test(attachmentPath)) {
          throw new TypeError('invalid_attachment_path');
        }
        if (typeof attachmentName !== 'string' || !attachmentName.trim() || attachmentName.length > 160 ||
            /[\/\\\x00-\x1f\x7f]/.test(attachmentName)) {
          throw new TypeError('invalid_attachment_name');
        }
        if (typeof attachmentMime !== 'string' || !attachmentMime.trim() || attachmentMime.length > 127 ||
            /[\r\n\x00]/.test(attachmentMime)) {
          throw new TypeError('invalid_attachment_mime');
        }
        if (!Number.isSafeInteger(attachmentSize) || attachmentSize < 1 || attachmentSize > 50 * 1024 * 1024) {
          throw new TypeError('invalid_attachment_size');
        }
        if (messageType === 'image' && (!attachmentMime.startsWith('image/') || attachmentSize > 10 * 1024 * 1024)) {
          throw new TypeError('invalid_attachment_type_or_size');
        }
        if (messageType === 'video' && (!attachmentMime.startsWith('video/') || attachmentSize > 50 * 1024 * 1024)) {
          throw new TypeError('invalid_attachment_type_or_size');
        }
        if (messageType === 'audio' && !attachmentMime.startsWith('audio/')) {
          throw new TypeError('invalid_attachment_type_or_size');
        }
      } else if (attachmentName !== null || attachmentMime !== null || attachmentSize !== null) {
        throw new TypeError('invalid_attachment_metadata');
      }

      const result = await pool.query(
        `INSERT INTO signals.messages
          (conversation_id, sender_id, body, message_type, attachment_path,
           attachment_name, attachment_mime, attachment_size, metadata, client_message_id)
         SELECT $1, $2, NULLIF($3, ''), $4, $5, $6, $7, $8, $9::jsonb, $10
          WHERE EXISTS (SELECT 1 FROM signals.conversation_members
                         WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL)
         ON CONFLICT (sender_id, client_message_id)
           WHERE client_message_id IS NOT NULL
         DO NOTHING
         RETURNING id, conversation_id, sender_id, body, message_type,
                   attachment_path, attachment_name, attachment_mime, attachment_size,
                   metadata, created_at, edited_at, deleted_at`,
        [conversationId, principal.userId, body.trim(), messageType, attachmentPath,
          attachmentName, attachmentMime, attachmentSize, JSON.stringify(metadata), clientMessageId]
      );
      if (result.rows[0]) {
        await pool.query('UPDATE signals.conversations SET updated_at = now() WHERE id = $1', [conversationId]);
        return { ...result.rows[0], duplicate: false };
      }
      if (clientMessageId) {
        const existing = await pool.query(
          `SELECT id, conversation_id, sender_id, body, message_type,
                  attachment_path, attachment_name, attachment_mime, attachment_size,
                  metadata, created_at, edited_at, deleted_at
             FROM signals.messages WHERE sender_id = $1 AND client_message_id = $2`,
          [principal.userId, clientMessageId]
        );
        if (existing.rows[0]?.conversation_id === conversationId) return { ...existing.rows[0], duplicate: true };
        if (existing.rows[0]) throw Object.assign(new Error('client_message_id_conflict'), { code: '23505' });
      }
      throw Object.assign(new Error('conversation_forbidden'), { code: '42501' });
    },

    async editMessage(principal, messageId, body) {
      requirePrincipal(principal);
      requireUuid(messageId, 'invalid_message_id');
      if (typeof body !== 'string' || !body.trim() || body.length > 100000) throw new TypeError('invalid_message_body');
      const result = await pool.query(
        `UPDATE signals.messages msg
            SET body = $3, edited_at = now()
          WHERE msg.id = $1 AND msg.sender_id = $2
            AND msg.deleted_at IS NULL AND msg.message_type = 'text'
            AND EXISTS (SELECT 1 FROM signals.conversation_members cm
                         WHERE cm.conversation_id = msg.conversation_id
                           AND cm.user_id = $2 AND cm.left_at IS NULL)
         RETURNING msg.id, msg.conversation_id, msg.sender_id, msg.body, msg.created_at, msg.edited_at`,
        [messageId, principal.userId, body.trim()]
      );
      if (!result.rows[0]) throw Object.assign(new Error('message_not_editable'), { code: '42501' });
      return result.rows[0];
    },

    async deleteMessage(principal, messageId) {
      requirePrincipal(principal);
      requireUuid(messageId, 'invalid_message_id');
      const result = await pool.query(
        `UPDATE signals.messages msg
            SET body = NULL, attachment_path = NULL, attachment_name = NULL,
                attachment_mime = NULL, attachment_size = NULL,
                metadata = '{}'::jsonb, deleted_at = now()
          WHERE msg.id = $1 AND msg.sender_id = $2 AND msg.deleted_at IS NULL
            AND EXISTS (SELECT 1 FROM signals.conversation_members cm
                         WHERE cm.conversation_id = msg.conversation_id
                           AND cm.user_id = $2 AND cm.left_at IS NULL)
         RETURNING msg.id, msg.conversation_id, msg.sender_id, msg.deleted_at`,
        [messageId, principal.userId]
      );
      if (!result.rows[0]) throw Object.assign(new Error('message_not_deletable'), { code: '42501' });
      return result.rows[0];
    },

    async markConversationRead(principal, conversationId) {
      requirePrincipal(principal);
      requireUuid(conversationId, 'invalid_conversation_id');
      const result = await pool.query(
        `INSERT INTO signals.message_reads (message_id, user_id)
         SELECT msg.id, $2 FROM signals.messages msg
          WHERE msg.conversation_id = $1 AND msg.sender_id <> $2
            AND msg.deleted_at IS NULL
            AND EXISTS (SELECT 1 FROM signals.conversation_members cm
                         WHERE cm.conversation_id = $1 AND cm.user_id = $2 AND cm.left_at IS NULL)
         ON CONFLICT (message_id, user_id) DO NOTHING
         RETURNING message_id`,
        [conversationId, principal.userId]
      );
      return { markedCount: result.rows.length };
    },

    async getUnreadCounts(principal) {
      requirePrincipal(principal);
      const result = await pool.query(
        `SELECT msg.conversation_id, count(*)::int AS unread_count
           FROM signals.messages msg
           JOIN signals.conversation_members cm
             ON cm.conversation_id = msg.conversation_id AND cm.user_id = $1 AND cm.left_at IS NULL
           LEFT JOIN signals.message_reads mr ON mr.message_id = msg.id AND mr.user_id = $1
          WHERE msg.sender_id <> $1 AND msg.deleted_at IS NULL AND mr.message_id IS NULL
          GROUP BY msg.conversation_id ORDER BY msg.conversation_id`,
        [principal.userId]
      );
      return result.rows;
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
