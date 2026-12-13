-- SpaceSignals short-lived WebRTC signaling envelopes.
-- Audio/video media remains peer-to-peer; only SDP/ICE control messages are stored.
BEGIN;
CREATE TABLE IF NOT EXISTS signals.call_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES signals.conversations(id) ON DELETE CASCADE,
  call_id uuid NOT NULL,
  sender_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('invite','accept','reject','busy','hangup','offer','answer','ice')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 minutes'),
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS signals_call_signals_recipient_pending_idx
  ON signals.call_signals(recipient_id, created_at, id);
CREATE INDEX IF NOT EXISTS signals_call_signals_expiry_idx
  ON signals.call_signals(expires_at);
GRANT SELECT, INSERT, DELETE ON signals.call_signals TO riverdb_app;
INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('008', 'SpaceSignals short-lived WebRTC call signaling')
ON CONFLICT (version) DO NOTHING;
COMMIT;
