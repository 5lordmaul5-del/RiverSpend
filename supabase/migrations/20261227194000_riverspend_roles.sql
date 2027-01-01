-- RiverSpend roles: CEO > vice_ceo > collaborator(category) > customer > guest(no row)
begin;

create table if not exists public.rs_user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('ceo','vice_ceo','collaborator','customer')),
  category text check (category in ('shop','spacesignals','scrollchat','support','marketing','general')),
  granted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (role <> 'collaborator' or category is not null)
);
alter table public.rs_user_roles enable row level security;

drop policy if exists rs_user_roles_read_own on public.rs_user_roles;
create policy rs_user_roles_read_own on public.rs_user_roles
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.rs_role_audit (
  id bigint generated always as identity primary key,
  target_user_id uuid not null,
  actor_user_id uuid,
  action text not null,
  role text,
  category text,
  created_at timestamptz not null default now()
);
alter table public.rs_role_audit enable row level security;

-- A signed-in user may read only their own role. All writes and audit access
-- are server-side, after authorization checks in trusted code.
revoke all on table public.rs_user_roles, public.rs_role_audit
from public, anon, authenticated;
grant select on table public.rs_user_roles to authenticated;
grant all on table public.rs_user_roles, public.rs_role_audit to service_role;

commit;
