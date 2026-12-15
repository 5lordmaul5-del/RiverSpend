-- RiverControl command hierarchy: one immutable owner, delegated scoped roles.
create table if not exists river_control.governance (
  singleton boolean primary key default true check (singleton),
  owner_user_id uuid,
  owner_label text not null default 'Comandante RiverSpend',
  bootstrap_state text not null default 'owner_not_bound'
    check (bootstrap_state in ('owner_not_bound','owner_bound')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint governance_owner_state_check check (
    (bootstrap_state = 'owner_not_bound' and owner_user_id is null) or
    (bootstrap_state = 'owner_bound' and owner_user_id is not null)
  )
);

insert into river_control.governance(singleton)
values (true) on conflict (singleton) do nothing;

create table if not exists river_control.delegated_commands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  display_label text not null,
  role_title text not null default 'Collaboratore',
  scopes text[] not null default '{}',
  granted_by uuid not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint delegated_commands_no_owner_role check (role_title <> 'Comandante')
);

create unique index if not exists delegated_commands_one_active_grant
  on river_control.delegated_commands(user_id) where active;

create table if not exists river_control.command_approvals (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null references river_control.operations(id) on delete cascade,
  requested_by uuid not null,
  approved_by uuid,
  approval_scope text not null check (approval_scope in ('draft','content_publish','code_change','production_deploy','security_admin','user_admin')),
  decision text not null default 'pending' check (decision in ('pending','approved','rejected','cancelled')),
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create index if not exists delegated_commands_user_active_idx
  on river_control.delegated_commands(user_id) where active;
create index if not exists command_approvals_operation_idx
  on river_control.command_approvals(operation_id, created_at desc);

-- The service role is the only database-facing principal for this private control plane.
revoke all on all tables in schema river_control from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema river_control to service_role;
