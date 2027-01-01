-- RSPC Command Center foundation.
-- Safe against the existing RiverSpend analytics schema:
-- rs_analytics_events is intentionally NOT recreated or altered here.
-- All operational tables are server-side only; browser roles receive no table privileges.
begin;

create table if not exists public.rs_expenses (
  id uuid primary key default gen_random_uuid(),
  category text,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  currency text not null default 'EUR' check (char_length(currency) = 3),
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.rs_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  status text not null default 'requested'
    check (status in ('requested','approved','rejected','received','refunded','closed')),
  amount numeric(14,2) not null default 0 check (amount >= 0),
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.rs_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  carrier text,
  transport text check (transport in ('courier','truck','plane','ship','other')),
  status text not null default 'preparing'
    check (status in ('preparing','ready','shipped','in_transit','delivered','exception','cancelled','returned')),
  origin_country text,
  destination_country text,
  tracking_code text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  check (delivered_at is null or shipped_at is null or delivered_at >= shipped_at)
);

create table if not exists public.rs_suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text,
  contact text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.rs_employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  full_name text,
  role text,
  department text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.rs_payroll (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references public.rs_employees(id) on delete restrict,
  period text,
  gross numeric(14,2) not null default 0 check (gross >= 0),
  net numeric(14,2) not null default 0 check (net >= 0 and net <= gross),
  status text not null default 'draft'
    check (status in ('draft','approved','paid','cancelled')),
  created_at timestamptz not null default now()
);

-- Keep the pre-existing rs_analytics_events table and its established
-- event_type/category/product_id/session_id/metadata contract untouched.

alter table public.rs_expenses enable row level security;
alter table public.rs_returns enable row level security;
alter table public.rs_shipments enable row level security;
alter table public.rs_suppliers enable row level security;
alter table public.rs_employees enable row level security;
alter table public.rs_payroll enable row level security;

-- No direct browser access. Access must go through trusted server code
-- using the service role and server-side authorization checks.
revoke all on table
  public.rs_expenses,
  public.rs_returns,
  public.rs_shipments,
  public.rs_suppliers,
  public.rs_employees,
  public.rs_payroll
from public, anon, authenticated;

grant all on table
  public.rs_expenses,
  public.rs_returns,
  public.rs_shipments,
  public.rs_suppliers,
  public.rs_employees,
  public.rs_payroll
to service_role;

commit;
