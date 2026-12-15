-- RiverVPS control-plane bootstrap schema.
-- REVIEW AND APPLY ONLY AFTER APPROVAL. This file is not auto-executed.
-- All resources are private to server-side service_role; no browser CRUD grants.

create table if not exists public.river_vps_hosts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  provider text not null default 'owned-hardware',
  hypervisor text not null default 'kvm-libvirt',
  status text not null default 'unregistered'
    check (status in ('unregistered','enrolling','online','offline','maintenance','disabled')),
  cpu_threads integer check (cpu_threads is null or cpu_threads > 0),
  memory_mb bigint check (memory_mb is null or memory_mb > 0),
  storage_gb bigint check (storage_gb is null or storage_gb > 0),
  agent_version text,
  last_heartbeat_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.river_vps_instances (
  id uuid primary key default gen_random_uuid(),
  tenant_user_id uuid not null references auth.users(id) on delete restrict,
  host_id uuid references public.river_vps_hosts(id) on delete restrict,
  name text not null,
  image_key text not null,
  vcpu integer not null check (vcpu between 1 and 64),
  memory_mb integer not null check (memory_mb between 512 and 262144),
  disk_gb integer not null check (disk_gb between 10 and 4096),
  status text not null default 'requested'
    check (status in ('requested','queued','provisioning','running','stopped','failed','deleting','deleted')),
  ipv4 inet,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists river_vps_instances_tenant_created_idx
  on public.river_vps_instances(tenant_user_id, created_at desc);
create index if not exists river_vps_instances_host_status_idx
  on public.river_vps_instances(host_id, status);

create table if not exists public.river_vps_jobs (
  id uuid primary key default gen_random_uuid(),
  instance_id uuid references public.river_vps_instances(id) on delete restrict,
  requested_by uuid references auth.users(id) on delete restrict,
  action text not null check (action in ('provision','start','stop','restart','snapshot','resize','delete','reconcile')),
  status text not null default 'queued'
    check (status in ('queued','claimed','running','succeeded','failed','cancelled')),
  idempotency_key text not null unique,
  request jsonb not null default '{}'::jsonb,
  result_redacted jsonb not null default '{}'::jsonb,
  error_code text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists river_vps_jobs_status_created_idx
  on public.river_vps_jobs(status, created_at);

create table if not exists public.river_vps_audit_events (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  resource_type text not null,
  resource_id text,
  outcome text not null check (outcome in ('accepted','denied','failed')),
  details_redacted jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists river_vps_audit_created_idx
  on public.river_vps_audit_events(created_at desc);

alter table public.river_vps_hosts enable row level security;
alter table public.river_vps_instances enable row level security;
alter table public.river_vps_jobs enable row level security;
alter table public.river_vps_audit_events enable row level security;

revoke all on public.river_vps_hosts, public.river_vps_instances,
  public.river_vps_jobs, public.river_vps_audit_events
  from public, anon, authenticated;
grant select, insert, update, delete on public.river_vps_hosts,
  public.river_vps_instances, public.river_vps_jobs,
  public.river_vps_audit_events to service_role;
revoke all on sequence public.river_vps_audit_events_id_seq from public, anon, authenticated;
grant usage, select on sequence public.river_vps_audit_events_id_seq to service_role;
