create schema if not exists river_control;
revoke all on schema river_control from public, anon, authenticated;
grant usage on schema river_control to service_role;

create table if not exists river_control.apps (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  display_name text not null,
  repository text,
  vercel_project text,
  status text not null default 'planned' check (status in ('planned','connected','building','live','paused','error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists river_control.operations (
  id uuid primary key default gen_random_uuid(),
  app_id uuid references river_control.apps(id) on delete set null,
  requested_by text not null,
  instruction text not null,
  operation_type text not null,
  status text not null default 'pending' check (status in ('pending','approved','running','succeeded','failed','rolled_back','cancelled')),
  plan jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists river_control.deployments (
  id uuid primary key default gen_random_uuid(),
  app_id uuid references river_control.apps(id) on delete set null,
  provider text not null check (provider in ('riverdeploy','vercel','other')),
  external_id text,
  commit_sha text,
  deployment_url text,
  status text not null default 'queued',
  created_at timestamptz not null default now()
);

create table if not exists river_control.api_key_metadata (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  provider text not null,
  secret_reference text not null,
  last_four text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists river_control_operations_status_created_idx
  on river_control.operations(status, created_at desc);
create index if not exists river_control_deployments_app_created_idx
  on river_control.deployments(app_id, created_at desc);

insert into river_control.apps (slug, display_name, repository, vercel_project, status)
values
 ('riverspendshop','RiverSpendShop','5lordmaul5-del/RiverSpend','river-spend','connected'),
 ('spacesignals','SpaceSignals','5lordmaul5-del/RiverSpend','spacesignals-v2','connected'),
 ('scrollchat','ScrollChat','5lordmaul5-del/RiverSpend',null,'connected'),
 ('riverssai','RiverSSAI','5lordmaul5-del/RiverSpend',null,'connected')
on conflict (slug) do update set
 display_name=excluded.display_name,
 repository=excluded.repository,
 vercel_project=coalesce(excluded.vercel_project, river_control.apps.vercel_project),
 updated_at=now();

grant select, insert, update, delete on all tables in schema river_control to service_role;
