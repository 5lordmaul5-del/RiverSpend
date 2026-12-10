CREATE TABLE IF NOT EXISTS river_ai_memories (
  id BIGSERIAL PRIMARY KEY,
  owner_id TEXT NOT NULL DEFAULT 'owner',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'note',
  source TEXT NOT NULL DEFAULT 'river-ai',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS river_ai_memories_owner_created_idx
  ON river_ai_memories (owner_id, created_at DESC);
CREATE TABLE IF NOT EXISTS river_ai_audit (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS river_ai_audit_created_idx ON river_ai_audit (created_at DESC);

CREATE TABLE IF NOT EXISTS river_ai_custom_agents (
  id BIGSERIAL PRIMARY KEY,
  owner_id TEXT NOT NULL DEFAULT 'owner',
  agent_key TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  sector TEXT NOT NULL DEFAULT 'Personalizzato',
  prompt TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(owner_id, agent_key),
  CHECK (agent_key ~ '^[a-z][a-z0-9_]{2,39}$'),
  CHECK (char_length(name) BETWEEN 2 AND 80),
  CHECK (char_length(role) BETWEEN 2 AND 100),
  CHECK (char_length(prompt) BETWEEN 20 AND 2000)
);
CREATE INDEX IF NOT EXISTS river_ai_custom_agents_owner_idx
  ON river_ai_custom_agents(owner_id, enabled, created_at DESC);
