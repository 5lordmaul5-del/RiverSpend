-- RiverAI shared personalization and public innovation radar.
-- Schema only: no production database is changed by this migration file.
create table if not exists public.rs_ai_personalization_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  diversity_mode text not null default 'balanced' check (diversity_mode in ('balanced','explore','focused')),
  muted_categories text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.rs_ai_personalization_preferences enable row level security;
drop policy if exists "Users manage own RiverAI preferences" on public.rs_ai_personalization_preferences;
create policy "Users manage own RiverAI preferences" on public.rs_ai_personalization_preferences
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.rs_ai_personalization_preferences to authenticated;

create table if not exists public.rs_ai_personalization_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  surface text not null check (surface in ('scrollchat','social','shop','rs_spons')),
  event_type text not null check (event_type in ('impression','watch','skip','like','comment','follow','save','hide','search','product_view','cart_add','purchase','ad_click')),
  content_id text,
  category text,
  watch_seconds integer not null default 0 check (watch_seconds between 0 and 86400),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.rs_ai_personalization_events drop constraint if exists rs_ai_personalization_events_event_type_check;
alter table public.rs_ai_personalization_events add constraint rs_ai_personalization_events_event_type_check check (event_type in ('impression','watch','skip','like','comment','follow','save','hide','search','product_view','cart_add','purchase','ad_click'));
create index if not exists rs_ai_personalization_user_time_idx on public.rs_ai_personalization_events(user_id, created_at desc);
create index if not exists rs_ai_personalization_category_idx on public.rs_ai_personalization_events(user_id, category, created_at desc);
alter table public.rs_ai_personalization_events enable row level security;
drop policy if exists "Users read own RiverAI signals" on public.rs_ai_personalization_events;
create policy "Users read own RiverAI signals" on public.rs_ai_personalization_events
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users write own opted-in RiverAI signals" on public.rs_ai_personalization_events;
create policy "Users write own opted-in RiverAI signals" on public.rs_ai_personalization_events
  for insert to authenticated with check (
    auth.uid() = user_id and exists (
      select 1 from public.rs_ai_personalization_preferences p
      where p.user_id = auth.uid() and p.enabled = true
    )
  );
grant select, insert on public.rs_ai_personalization_events to authenticated;

create table if not exists public.rs_ai_innovation_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source_url text not null unique,
  source_type text not null default 'official_blog' check (source_type in ('official_blog','release_notes','public_press','public_docs')),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.rs_ai_innovation_findings (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.rs_ai_innovation_sources(id) on delete set null,
  title text not null,
  summary text not null,
  source_url text not null,
  detected_at timestamptz not null default now(),
  status text not null default 'pending_review' check (status in ('pending_review','approved_for_research','prototype','adopted','rejected')),
  originality_notes text not null default '',
  created_at timestamptz not null default now()
);
alter table public.rs_ai_innovation_sources enable row level security;
alter table public.rs_ai_innovation_findings enable row level security;
drop policy if exists "RiverAI admins manage innovation sources" on public.rs_ai_innovation_sources;
create policy "RiverAI admins manage innovation sources" on public.rs_ai_innovation_sources
  for all to authenticated using (exists (select 1 from public.rs_admin_roles r where r.user_id = auth.uid() and r.role = 'admin'))
  with check (exists (select 1 from public.rs_admin_roles r where r.user_id = auth.uid() and r.role = 'admin'));
drop policy if exists "RiverAI admins manage innovation findings" on public.rs_ai_innovation_findings;
create policy "RiverAI admins manage innovation findings" on public.rs_ai_innovation_findings
  for all to authenticated using (exists (select 1 from public.rs_admin_roles r where r.user_id = auth.uid() and r.role = 'admin'))
  with check (exists (select 1 from public.rs_admin_roles r where r.user_id = auth.uid() and r.role = 'admin'));
grant select, insert, update, delete on public.rs_ai_innovation_sources to authenticated;
grant select, insert, update, delete on public.rs_ai_innovation_findings to authenticated;
