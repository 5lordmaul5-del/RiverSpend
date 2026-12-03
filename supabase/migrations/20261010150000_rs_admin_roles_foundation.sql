-- Foundational role registry required by admin-only RiverSpend policies.
-- No administrator is seeded here: assigning roles must happen through a trusted
-- server-side service_role operation after explicit authorization.
create table if not exists public.rs_admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin')),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

alter table public.rs_admin_roles enable row level security;
revoke all on public.rs_admin_roles from public, anon, authenticated;
grant all on public.rs_admin_roles to service_role;

comment on table public.rs_admin_roles is
  'Server-managed admin role registry. No client-side role assignment or direct reads.';
