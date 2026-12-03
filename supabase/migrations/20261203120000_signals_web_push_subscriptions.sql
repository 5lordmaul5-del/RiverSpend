-- Store one Web Push endpoint per signed-in Signals user/device.
create table if not exists public.rs_signals_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rs_signals_push_subscriptions_user_idx
  on public.rs_signals_push_subscriptions(user_id);

alter table public.rs_signals_push_subscriptions enable row level security;
revoke all on public.rs_signals_push_subscriptions from anon, authenticated;
-- Access is server-only through the Supabase service role. No browser policy is granted.

-- Idempotency receipts prevent a caller from replaying the same push event.
create table if not exists public.rs_signals_push_dispatches (
  event_kind text not null check (event_kind in ('message','call')),
  event_id uuid not null,
  subscription_id uuid not null references public.rs_signals_push_subscriptions(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (event_kind, event_id, subscription_id)
);
alter table public.rs_signals_push_dispatches enable row level security;
revoke all on public.rs_signals_push_dispatches from anon, authenticated;

grant all on public.rs_signals_push_subscriptions to service_role;
grant all on public.rs_signals_push_dispatches to service_role;
