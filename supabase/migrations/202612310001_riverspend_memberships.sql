-- RiverSpend Pay / Membership foundation.
-- This migration is intentionally NOT applied to the live database yet.
-- It stores subscription metadata only; never card numbers, CVCs, or bank credentials.

create table if not exists public.rs_membership_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  app_code text not null default 'ECOSYSTEM',
  name text not null,
  description text,
  amount_cents integer not null default 0 check (amount_cents >= 0),
  currency text not null default 'EUR' check (currency = upper(currency)),
  billing_interval text not null default 'month' check (billing_interval in ('month','year','one_time')),
  stripe_price_id text,
  is_published boolean not null default false,
  checkout_enabled boolean not null default false,
  features jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rs_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  plan_id uuid not null references public.rs_membership_plans(id) on delete restrict,
  app_code text not null default 'ECOSYSTEM',
  provider text not null default 'stripe' check (provider in ('stripe')),
  provider_customer_id text,
  provider_subscription_id text unique,
  status text not null default 'incomplete'
    check (status in ('incomplete','trialing','active','past_due','canceled','unpaid','paused','incomplete_expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rs_memberships_user_status_idx
  on public.rs_memberships(user_id, status);
create index if not exists rs_memberships_app_status_idx
  on public.rs_memberships(app_code, status);

create table if not exists public.rs_membership_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'stripe',
  provider_event_id text not null unique,
  event_type text not null,
  processed_at timestamptz not null default now(),
  payload_summary jsonb not null default '{}'::jsonb
);

alter table public.rs_membership_plans enable row level security;
alter table public.rs_memberships enable row level security;
alter table public.rs_membership_events enable row level security;

drop policy if exists "Published membership plans are readable" on public.rs_membership_plans;
create policy "Published membership plans are readable"
  on public.rs_membership_plans for select to anon, authenticated
  using (is_published = true);

drop policy if exists "Users read their own memberships" on public.rs_memberships;
create policy "Users read their own memberships"
  on public.rs_memberships for select to authenticated
  using ((select auth.uid()) = user_id);

-- No client write policies: checkout and webhook writes happen server-side only.
revoke all on public.rs_membership_events from anon, authenticated;
revoke insert, update, delete on public.rs_membership_plans from anon, authenticated;
revoke insert, update, delete on public.rs_memberships from anon, authenticated;
grant select on public.rs_membership_plans to anon, authenticated;
grant select on public.rs_memberships to authenticated;

-- No live plans are seeded or activated by this migration.
