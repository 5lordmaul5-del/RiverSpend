/**
 * Convert RiverDB Signals API records to the legacy SpaceSignals view model.
 * This module is deliberately pure: it never performs I/O or guesses identities.
 */
export function mapRiverDbConversation(row) {
  if (!row || typeof row.id !== 'string') throw new TypeError('invalid_signals_conversation');
  return {
    ...row,
    last_message_at: row.last_message_at ?? row.updated_at ?? row.created_at ?? null
  };
}

export function mapRiverDbMessage(row) {
  if (!row || typeof row.id !== 'string') throw new TypeError('invalid_signals_message');
  return {
    ...row,
    // RiverDB internal UUIDs must never be compared with Supabase Auth user IDs
    // in the browser. Prefer the verified external subject supplied by the API.
    sender_id: row.sender_external_subject || row.sender_id,
    read_at: row.read_at ?? null,
    displayBody: row.body ?? ''
  };
}

export function mapRiverDbMember(row) {
  if (!row || typeof row.user_id !== 'string') throw new TypeError('invalid_signals_member');
  return { ...row, user_id: row.external_subject || row.user_id };
}

export function mapRiverDbUnreadCounts(rows) {
  if (!Array.isArray(rows)) throw new TypeError('invalid_signals_unread_counts');
  return Object.fromEntries(rows.map((row) => [
    row.conversation_id,
    Math.max(0, Number(row.unread_count) || 0)
  ]));
}
