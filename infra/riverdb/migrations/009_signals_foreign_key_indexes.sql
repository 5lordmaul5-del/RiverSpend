-- Cover foreign-key lookup paths identified by the isolated Supabase database linter.
-- These indexes support deletes/updates on referenced rows and call-signal cleanup/lookups.
BEGIN;

CREATE INDEX IF NOT EXISTS signals_call_signals_conversation_idx
  ON signals.call_signals (conversation_id);

CREATE INDEX IF NOT EXISTS signals_call_signals_sender_idx
  ON signals.call_signals (sender_id);

CREATE INDEX IF NOT EXISTS signals_conversations_created_by_idx
  ON signals.conversations (created_by);

CREATE INDEX IF NOT EXISTS signals_conversations_direct_user_high_idx
  ON signals.conversations (direct_user_high);

INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('009', 'Cover SpaceSignals foreign-key lookup paths')
ON CONFLICT (version) DO NOTHING;

COMMIT;
