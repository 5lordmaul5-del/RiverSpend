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


-- Atomic and idempotent request creation. Apply only after explicit approval.
create or replace function public.river_vps_request_provision(
  p_request_id uuid,
  p_actor_user_id uuid,
  p_name text,
  p_image_key text,
  p_vcpu integer,
  p_memory_mb integer,
  p_disk_gb integer
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request jsonb;
  v_existing_actor uuid;
  v_existing_action text;
  v_existing_request jsonb;
  v_instance jsonb;
  v_job jsonb;
  v_instance_id uuid;
begin
  if p_request_id is null or p_actor_user_id is null then
    raise exception 'request_id and actor are required' using errcode = '22023';
  end if;
  if p_name !~ '^[a-zA-Z0-9][a-zA-Z0-9-]{1,29}$'
     or p_image_key <> 'ubuntu-24.04-lts'
     or p_vcpu not between 1 and 2
     or p_memory_mb not between 512 and 4096
     or p_disk_gb not between 10 and 40 then
    raise exception 'invalid lab request' using errcode = '22023';
  end if;

  v_request := jsonb_build_object(
    'image_key', p_image_key,
    'vcpu', p_vcpu,
    'memory_mb', p_memory_mb,
    'disk_gb', p_disk_gb,
    'name', p_name
  );

  select j.requested_by, j.action, j.request, to_jsonb(i), to_jsonb(j)
    into v_existing_actor, v_existing_action, v_existing_request, v_instance, v_job
    from public.river_vps_jobs j
    join public.river_vps_instances i on i.id = j.instance_id
   where j.idempotency_key = p_request_id::text;

  if found then
    if v_existing_actor <> p_actor_user_id
       or v_existing_action <> 'provision'
       or v_existing_request <> v_request then
      raise exception 'idempotency key conflict' using errcode = 'P0001';
    end if;
    return jsonb_build_object('instance', v_instance, 'job', v_job, 'replayed', true);
  end if;

  insert into public.river_vps_instances (
    tenant_user_id, name, image_key, vcpu, memory_mb, disk_gb, status
  ) values (
    p_actor_user_id, p_name, p_image_key, p_vcpu, p_memory_mb, p_disk_gb, 'requested'
  ) returning id into v_instance_id;

  insert into public.river_vps_jobs (
    instance_id, requested_by, action, status, idempotency_key, request
  ) values (
    v_instance_id, p_actor_user_id, 'provision', 'queued', p_request_id::text, v_request
  ) returning to_jsonb(river_vps_jobs) into v_job;

  insert into public.river_vps_audit_events (
    actor_user_id, event_type, resource_type, resource_id, outcome, details_redacted
  ) values (
    p_actor_user_id, 'instance.provision.requested', 'instance',
    v_instance_id::text, 'accepted',
    jsonb_build_object('job_id', v_job->>'id', 'vcpu', p_vcpu,
      'memory_mb', p_memory_mb, 'disk_gb', p_disk_gb, 'image_key', p_image_key)
  );

  select to_jsonb(i) into v_instance
    from public.river_vps_instances i where i.id = v_instance_id;

  return jsonb_build_object('instance', v_instance, 'job', v_job, 'replayed', false);

exception
  when unique_violation then
    -- A concurrent retry may win the unique idempotency-key insert.
    -- The exception rolls back this attempt's instance/job/audit as one unit.
    select j.requested_by, j.action, j.request, to_jsonb(i), to_jsonb(j)
      into v_existing_actor, v_existing_action, v_existing_request, v_instance, v_job
      from public.river_vps_jobs j
      join public.river_vps_instances i on i.id = j.instance_id
     where j.idempotency_key = p_request_id::text;

    if found
       and v_existing_actor = p_actor_user_id
       and v_existing_action = 'provision'
       and v_existing_request = v_request then
      return jsonb_build_object('instance', v_instance, 'job', v_job, 'replayed', true);
    end if;
    raise exception 'idempotency key conflict' using errcode = 'P0001';
end;
$;

revoke all on function public.river_vps_request_provision(uuid, uuid, text, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.river_vps_request_provision(uuid, uuid, text, text, integer, integer, integer)
  to service_role;
