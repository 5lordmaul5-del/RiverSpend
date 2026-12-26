-- RiverSSAI Phase 1: durable task/run tracking.
-- Additive only: does not alter or delete existing RiverSpend data.
CREATE TABLE IF NOT EXISTS public.river_ai_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  task_type TEXT NOT NULL DEFAULT 'agent_task',
  agent_key TEXT NOT NULL,
  title TEXT NOT NULL,
  input JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  priority SMALLINT NOT NULL DEFAULT 100 CHECK (priority BETWEEN 0 AND 1000),
  result JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS river_ai_tasks_user_created_idx
  ON public.river_ai_tasks (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS river_ai_tasks_status_priority_idx
  ON public.river_ai_tasks (status, priority, created_at);

CREATE TABLE IF NOT EXISTS public.river_ai_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID REFERENCES public.river_ai_tasks(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  agent_key TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'succeeded', 'failed')),
  input_summary TEXT NOT NULL DEFAULT '',
  output_summary TEXT,
  tool_calls JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS river_ai_runs_user_created_idx
  ON public.river_ai_runs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS river_ai_runs_task_idx
  ON public.river_ai_runs (task_id, created_at DESC);

ALTER TABLE public.river_ai_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.river_ai_runs ENABLE ROW LEVEL SECURITY;

-- Only the server-side service role may access orchestration records.
-- Browser roles receive no table privileges and no RLS policies.
REVOKE ALL ON TABLE public.river_ai_tasks FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.river_ai_runs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.river_ai_tasks TO service_role;
GRANT ALL ON TABLE public.river_ai_runs TO service_role;
