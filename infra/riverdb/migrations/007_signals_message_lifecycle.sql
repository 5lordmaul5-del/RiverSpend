-- SpaceSignals message lifecycle: idempotent sends, edits, tombstones and unread queries.
BEGIN;
ALTER TABLE signals.messages
  ADD COLUMN IF NOT EXISTS client_message_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS signals_messages_sender_client_id_uidx
  ON signals.messages(sender_id, client_message_id)
  WHERE client_message_id IS NOT NULL;
GRANT UPDATE ON signals.messages TO riverdb_app;
CREATE INDEX IF NOT EXISTS signals_messages_unread_lookup_idx
  ON signals.messages(conversation_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;
INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('007', 'SpaceSignals idempotent message lifecycle and unread indexing')
ON CONFLICT (version) DO NOTHING;
COMMIT;
