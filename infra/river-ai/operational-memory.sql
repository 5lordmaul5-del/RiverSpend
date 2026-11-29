-- RiverSSAI operational memory and task handoff schema (migration)
CREATE TABLE IF NOT EXISTS river_ssai_operational_memory (
  id BIGSERIAL PRIMARY KEY,
  project TEXT NOT NULL DEFAULT 'RiverSSAI',
  scope TEXT NOT NULL DEFAULT 'global',
  task_id TEXT,
  agent_id TEXT,
  kind TEXT NOT NULL DEFAULT 'observation',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  importance SMALLINT NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','superseded','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS river_ssai_memory_scope_idx ON river_ssai_operational_memory(scope, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS river_ssai_memory_task_idx ON river_ssai_operational_memory(task_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS river_ssai_memory_tags_idx ON river_ssai_operational_memory USING GIN(tags);

CREATE TABLE IF NOT EXISTS river_ssai_task_queue (
  id TEXT PRIMARY KEY,
  parent_id TEXT,
  agent_id TEXT,
  task_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed','cancelled')),
  result JSONB,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS river_ssai_queue_status_idx ON river_ssai_task_queue(status, created_at);

-- Retry scheduling field, safe for repeat migration runs.
ALTER TABLE river_ssai_task_queue ADD COLUMN IF NOT EXISTS available_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS river_ssai_queue_available_idx ON river_ssai_task_queue(status, available_at, created_at);

-- Worker leases enable recovery of interrupted executions.
ALTER TABLE river_ssai_task_queue ADD COLUMN IF NOT EXISTS lease_until TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS river_ssai_queue_lease_idx ON river_ssai_task_queue(status, lease_until);
