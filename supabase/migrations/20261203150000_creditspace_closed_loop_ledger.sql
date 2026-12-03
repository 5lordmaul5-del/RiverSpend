-- CreditSpace closed-loop virtual credits foundation.
-- Credits are not money, are not redeemable, and cannot be transferred peer-to-peer.
create table if not exists public.rs_creditspace_accounts (
  user_id uuid primary key references auth.users(id) on delete restrict,
  balance bigint not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.rs_creditspace_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  entry_type text not null check (entry_type in ('sandbox_grant','spend','adjustment')),
  amount bigint not null check (amount > 0),
  balance_after bigint not null check (balance_after >= 0),
  reference text,
  idempotency_key text not null unique,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists rs_creditspace_ledger_user_created_idx
  on public.rs_creditspace_ledger(user_id, created_at desc);
alter table public.rs_creditspace_accounts enable row level security;
alter table public.rs_creditspace_ledger enable row level security;
drop policy if exists rs_creditspace_account_self_read on public.rs_creditspace_accounts;
create policy rs_creditspace_account_self_read on public.rs_creditspace_accounts
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists rs_creditspace_ledger_self_read on public.rs_creditspace_ledger;
create policy rs_creditspace_ledger_self_read on public.rs_creditspace_ledger
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.rs_creditspace_accounts from anon, authenticated;
revoke all on public.rs_creditspace_ledger from anon, authenticated;
grant select on public.rs_creditspace_accounts to authenticated;
grant select on public.rs_creditspace_ledger to authenticated;
grant all on public.rs_creditspace_accounts to service_role;
grant all on public.rs_creditspace_ledger to service_role;

create or replace function public.rs_creditspace_post(
  p_user_id uuid,
  p_entry_type text,
  p_amount bigint,
  p_idempotency_key text,
  p_description text,
  p_reference text default null,
  p_metadata jsonb default '{}'::jsonb
) returns table(entry_id uuid, new_balance bigint, was_duplicate boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_balance bigint;
  v_entry_id uuid;
  v_existing public.rs_creditspace_ledger%rowtype;
begin
  if p_user_id is null or p_amount is null or p_amount <= 0
     or p_entry_type not in ('sandbox_grant','spend','adjustment')
     or p_idempotency_key is null or length(trim(p_idempotency_key)) < 8
     or length(p_idempotency_key) > 180 then
    raise exception 'invalid_creditspace_entry';
  end if;

  insert into public.rs_creditspace_accounts(user_id) values (p_user_id)
  on conflict (user_id) do nothing;

  select * into v_existing from public.rs_creditspace_ledger
    where idempotency_key = p_idempotency_key;
  if found then
    if v_existing.user_id <> p_user_id or v_existing.amount <> p_amount
       or v_existing.entry_type <> p_entry_type then
      raise exception 'idempotency_key_conflict';
    end if;
    return query select v_existing.id, v_existing.balance_after, true;
    return;
  end if;

  select balance into v_balance from public.rs_creditspace_accounts
    where user_id = p_user_id for update;

  if p_entry_type = 'spend' then
    if v_balance < p_amount then raise exception 'insufficient_creditspace_balance'; end if;
    v_balance := v_balance - p_amount;
  else
    v_balance := v_balance + p_amount;
  end if;

  update public.rs_creditspace_accounts
    set balance = v_balance, updated_at = now()
    where user_id = p_user_id;

  insert into public.rs_creditspace_ledger(
    user_id, entry_type, amount, balance_after, reference,
    idempotency_key, description, metadata
  ) values (
    p_user_id, p_entry_type, p_amount, v_balance, p_reference,
    p_idempotency_key, left(coalesce(p_description,'Operazione CreditSpace'),180),
    coalesce(p_metadata,'{}'::jsonb)
  ) returning id into v_entry_id;

  return query select v_entry_id, v_balance, false;
end;
$$;
revoke all on function public.rs_creditspace_post(uuid,text,bigint,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.rs_creditspace_post(uuid,text,bigint,text,text,text,jsonb) to service_role;
