-- SpaceSignals core relational model for the independent RiverDB.
-- This is a new schema: it does not read, copy, or alter the Supabase database.
BEGIN;
CREATE TABLE IF NOT EXISTS identity.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS identity.external_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider ~ '^[a-z][a-z0-9_-]{1,31}$'),
  subject text NOT NULL CHECK (length(btrim(subject)) BETWEEN 1 AND 255),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, subject)
);
CREATE INDEX IF NOT EXISTS external_identities_user_idx ON identity.external_identities(user_id);
CREATE TABLE IF NOT EXISTS signals.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_type text NOT NULL DEFAULT 'direct' CHECK (conversation_type IN ('direct','group')),
  group_name text CHECK (group_name IS NULL OR length(btrim(group_name)) BETWEEN 1 AND 120),
  created_by uuid NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((conversation_type = 'group') OR group_name IS NULL)
);
CREATE TABLE IF NOT EXISTS signals.conversation_members (
  conversation_id uuid NOT NULL REFERENCES signals.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  member_role text NOT NULL DEFAULT 'member' CHECK (member_role IN ('owner','admin','member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY (conversation_id, user_id),
  CHECK (left_at IS NULL OR left_at >= joined_at)
);
CREATE INDEX IF NOT EXISTS signals_members_active_user_idx ON signals.conversation_members(user_id, conversation_id) WHERE left_at IS NULL;
CREATE TABLE IF NOT EXISTS signals.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES signals.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  body text,
  message_type text NOT NULL DEFAULT 'text',
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size bigint CHECK (attachment_size IS NULL OR attachment_size >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  read_at timestamptz,
  CHECK (body IS NULL OR length(body) <= 100000)
);
CREATE INDEX IF NOT EXISTS signals_messages_conversation_timeline_idx ON signals.messages(conversation_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS signals_messages_sender_idx ON signals.messages(sender_id, created_at DESC);
CREATE TABLE IF NOT EXISTS signals.message_reads (
  message_id uuid NOT NULL REFERENCES signals.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
CREATE INDEX IF NOT EXISTS signals_message_reads_user_idx ON signals.message_reads(user_id, read_at DESC);
INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('003', 'SpaceSignals identity mapping, conversations, memberships and messages')
ON CONFLICT (version) DO NOTHING;
COMMIT;
