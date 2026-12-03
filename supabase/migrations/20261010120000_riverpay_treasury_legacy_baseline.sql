-- Reconstruct the legacy Treasury schema for clean-room migration replay.
-- Based on read-only information_schema/pg_constraint inspection of the existing
-- project schema. No production rows or account seeds are copied.

create table if not exists public.rs_treasury_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  account_type text not null check (account_type in (
    'seller','river_spend','shipping','tax','supplier','accountant',
    'refunds','logistics','technology','marketing','reserve','other'
  )),
  currency text not null default 'EUR',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.rs_treasury_allocation_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  priority integer not null default 100,
  active boolean not null default true,
  seller_percent numeric not null default 0,
  river_spend_percent numeric not null default 0,
  shipping_percent numeric not null default 0,
  reserve_percent numeric not null default 0,
  other_percent numeric not null default 0,
  created_at timestamptz not null default now(),
  constraint allocation_percent_total check (
    seller_percent + river_spend_percent + shipping_percent + reserve_percent + other_percent = 100
  )
);

create table if not exists public.rs_revenue_sources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.rs_treasury_movements (
  id uuid primary key default gen_random_uuid(),
  order_id text,
  payment_id text,
  gross_amount numeric not null check (gross_amount >= 0),
  currency text not null default 'EUR',
  status text not null default 'planned'
    check (status in ('planned','reserved','pending_approval','approved','processing','paid','cancelled','failed','refunded','reversed')),
  allocation_rule_id uuid references public.rs_treasury_allocation_rules(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revenue_source_id uuid references public.rs_revenue_sources(id),
  source_reference text,
  description text,
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.rs_treasury_allocations (
  id uuid primary key default gen_random_uuid(),
  movement_id uuid not null references public.rs_treasury_movements(id) on delete cascade,
  account_id uuid not null references public.rs_treasury_accounts(id),
  amount numeric not null check (amount >= 0),
  currency text not null default 'EUR',
  allocation_type text not null,
  payout_status text not null default 'reserved'
    check (payout_status in ('reserved','pending_approval','approved','processing','paid','cancelled','failed')),
  created_at timestamptz not null default now()
);

alter table public.rs_treasury_accounts enable row level security;
alter table public.rs_treasury_allocation_rules enable row level security;
alter table public.rs_treasury_movements enable row level security;
alter table public.rs_treasury_allocations enable row level security;
alter table public.rs_revenue_sources enable row level security;

revoke all on public.rs_treasury_accounts from anon, authenticated;
revoke all on public.rs_treasury_allocation_rules from anon, authenticated;
revoke all on public.rs_treasury_movements from anon, authenticated;
revoke all on public.rs_treasury_allocations from anon, authenticated;
revoke all on public.rs_revenue_sources from anon, authenticated;
grant all on public.rs_treasury_accounts to service_role;
grant all on public.rs_treasury_allocation_rules to service_role;
grant all on public.rs_treasury_movements to service_role;
grant all on public.rs_treasury_allocations to service_role;
grant all on public.rs_revenue_sources to service_role;

-- The original routine is restored in a subsequent parity migration; this
-- fail-closed signature allows later privilege migrations to replay safely.
create or replace function public.rs_create_treasury_allocation(
  text, text, numeric, text, uuid, text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Treasury allocation routine is not enabled in the clean-room baseline';
end;
$$;
revoke all on function public.rs_create_treasury_allocation(text,text,numeric,text,uuid,text) from public, anon, authenticated;
grant execute on function public.rs_create_treasury_allocation(text,text,numeric,text,uuid,text) to service_role;
