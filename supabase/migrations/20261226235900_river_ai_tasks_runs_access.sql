-- Harden server-only access to the RiverSSAI orchestration tables.
-- The rows are read/written through the server-side service role only.
ALTER TABLE public.river_ai_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.river_ai_tasks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.river_ai_runs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.river_ai_tasks FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.river_ai_runs TO service_role;
GRANT ALL ON TABLE public.river_ai_tasks TO service_role;
