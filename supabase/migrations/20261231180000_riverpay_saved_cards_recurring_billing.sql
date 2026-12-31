-- RiverPay global saved cards, explicit recurring consent, subscriptions and invoice history.
-- Provider tokens only: never store PAN, CVC, or raw payment credentials.

create table if not exists public.rs_pay_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'stripe' check (provider = 'stripe'),
  provider_customer_id text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider)
);

create table if not exists public.rs_pay_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'stripe' check (provider = 'stripe'),
  provider_payment_method_id text not null unique,
  card_brand text,
  card_last4 text check (card_last4 is null or card_last4 ~ '^[0-9]{4}$'),
  exp_month integer check (exp_month is null or exp_month between 1 and 12),
  exp_year integer check (exp_year is null or exp_year between 2000 and 9999),
  is_default boolean not null default false,
  status text not null default 'active' check (status in ('active','detached')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider, provider_payment_method_id)
);
create unique index if not exists rs_pay_methods_one_default_per_user
  on public.rs_pay_methods(user_id) where is_default and status = 'active';
create index if not exists rs_pay_methods_user_created_idx
  on public.rs_pay_methods(user_id, created_at desc);

create table if not exists public.rs_pay_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service_code text not null,
  consent_type text not null check (consent_type in ('card_on_file','recurring_subscription','off_session_purchase')),
  terms_version text not null,
  amount_minor bigint,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  billing_interval text check (billing_interval is null or billing_interval in ('day','week','month','year')),
  accepted_at timestamptz not null default now(),
  revoked_at timestamptz,
  provider_reference text,
  idempotency_key text unique,
  metadata jsonb not null default '{}'::jsonb
);
create index if not exists rs_pay_consents_user_service_idx
  on public.rs_pay_consents(user_id, service_code, accepted_at desc);

create table if not exists public.rs_pay_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service_code text not null,
  plan_code text,
  provider text not null default 'stripe' check (provider = 'stripe'),
  provider_subscription_id text not null unique,
  provider_customer_id text not null,
  provider_price_id text not null,
  status text not null,
  amount_minor bigint,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  billing_interval text check (billing_interval is null or billing_interval in ('day','week','month','year')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  consent_id uuid references public.rs_pay_consents(id) on delete restrict,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rs_pay_subscriptions_user_status_idx
  on public.rs_pay_subscriptions(user_id, status, created_at desc);
create index if not exists rs_pay_subscriptions_service_idx
  on public.rs_pay_subscriptions(service_code, status);

create table if not exists public.rs_pay_invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_invoice_id text not null unique,
  provider_subscription_id text,
  service_code text,
  status text not null,
  amount_due_minor bigint,
  amount_paid_minor bigint,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  hosted_invoice_url text,
  invoice_pdf_url text,
  period_start timestamptz,
  period_end timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rs_pay_invoices_user_created_idx
  on public.rs_pay_invoices(user_id, created_at desc);

create table if not exists public.rs_pay_provider_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'stripe',
  provider_event_id text not null,
  event_type text not null,
  object_id text,
  processing_status text not null default 'processing'
    check (processing_status in ('processing','processed','failed')),
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique(provider, provider_event_id)
);
create index if not exists rs_pay_provider_events_status_idx
  on public.rs_pay_provider_events(processing_status, received_at);

alter table public.rs_pay_customers enable row level security;
alter table public.rs_pay_methods enable row level security;
alter table public.rs_pay_consents enable row level security;
alter table public.rs_pay_subscriptions enable row level security;
alter table public.rs_pay_invoices enable row level security;
alter table public.rs_pay_provider_events enable row level security;

drop policy if exists rs_pay_customers_read_own on public.rs_pay_customers;
create policy rs_pay_customers_read_own on public.rs_pay_customers
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists rs_pay_methods_read_own on public.rs_pay_methods;
create policy rs_pay_methods_read_own on public.rs_pay_methods
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists rs_pay_consents_read_own on public.rs_pay_consents;
create policy rs_pay_consents_read_own on public.rs_pay_consents
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists rs_pay_subscriptions_read_own on public.rs_pay_subscriptions;
create policy rs_pay_subscriptions_read_own on public.rs_pay_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists rs_pay_invoices_read_own on public.rs_pay_invoices;
create policy rs_pay_invoices_read_own on public.rs_pay_invoices
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.rs_pay_customers, public.rs_pay_methods, public.rs_pay_consents,
  public.rs_pay_subscriptions, public.rs_pay_invoices, public.rs_pay_provider_events from anon;
grant select on public.rs_pay_customers, public.rs_pay_methods, public.rs_pay_consents,
  public.rs_pay_subscriptions, public.rs_pay_invoices to authenticated;
revoke insert, update, delete on public.rs_pay_customers, public.rs_pay_methods, public.rs_pay_consents,
  public.rs_pay_subscriptions, public.rs_pay_invoices, public.rs_pay_provider_events from authenticated;
grant all on public.rs_pay_customers, public.rs_pay_methods, public.rs_pay_consents,
  public.rs_pay_subscriptions, public.rs_pay_invoices, public.rs_pay_provider_events to service_role;
