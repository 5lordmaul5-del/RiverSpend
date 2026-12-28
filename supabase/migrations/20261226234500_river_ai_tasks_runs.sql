-- RiverSSAI Fase 1: server-side task queue and run registry.
begin;

create table if not exists public.river_ai_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  agent text not null default 'nova',
  status text not null default 'running' check (status in ('running','done','error')),
  prompt text,
  answer text,
  tools_used text[] not null default '{}',
  agents_used text[] not null default '{}',
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.river_ai_tasks (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.river_ai_runs (id) on delete cascade,
  specialist text not null,
  task text not null,
  status text not null default 'pending' check (status in ('pending','running','done','error')),
  report text,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

alter table public.river_ai_runs enable row level security;
alter table public.river_ai_tasks enable row level security;

-- No direct browser access. RiverSSAI server uses service_role only.
revoke all on table public.river_ai_runs, public.river_ai_tasks
from public, anon, authenticated;
grant all on table public.river_ai_runs, public.river_ai_tasks to service_role;

commit;
