-- SpaceSignals: controlled tester access without collecting payments.
-- Tester rows are managed only by trusted server/database administrators.
create table if not exists public.signals_testers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.signals_testers enable row level security;
revoke all on public.signals_testers from anon, authenticated;
grant all on public.signals_testers to service_role;

create or replace function public.signals_has_lifetime_unlock(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(
    p_user_id is not null
    and p_user_id = auth.uid()
    and (
      exists (
        select 1 from public.signals_lifetime_unlocks u
        where u.user_id = p_user_id
          and u.product_code = 'SIGNALS_LIFETIME'
          and u.status = 'active'
      )
      or exists (
        select 1 from public.signals_testers t
        where t.user_id = p_user_id
          and t.active = true
      )
    ),
    false
  );
$function$;

revoke all on function public.signals_has_lifetime_unlock(uuid) from public, anon;
grant execute on function public.signals_has_lifetime_unlock(uuid) to authenticated;
