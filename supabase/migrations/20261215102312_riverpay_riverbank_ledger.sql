-- RiverPay / RiverBank ledger foundation.
-- This migration creates an internal accounting record only; it does not hold or move customer funds.
create schema if not exists river_finance;
revoke all on schema river_finance from public, anon, authenticated;
grant usage on schema river_finance to service_role;

create table if not exists river_finance.payment_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  order_reference text,
  purpose text not null check (purpose in ('shop_order','rs_spons_campaign','other')),
  provider text not null default 'unselected',
  method text not null check (method in ('card','prepaid','sepa_credit_transfer','sepa_instant','open_banking','wallet','cash_on_delivery','other')),
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null default 'EUR',
  status text not null default 'created' check (status in ('created','pending_customer_action','processing','succeeded','failed','cancelled','refunded','expired')),
  provider_reference text,
  idempotency_key text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_intents_user_created_idx on river_finance.payment_intents(user_id, created_at desc);
create index if not exists payment_intents_status_idx on river_finance.payment_intents(status, created_at desc);

create table if not exists river_finance.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  account_type text not null check (account_type in ('asset','liability','equity','income','expense')),
  currency char(3) not null default 'EUR',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists river_finance.ledger_journals (
  id uuid primary key default gen_random_uuid(),
  source_type text not null,
  source_reference text not null,
  idempotency_key text not null unique,
  currency char(3) not null default 'EUR',
  status text not null default 'posted' check (status in ('posted','reversed')),
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists river_finance.ledger_entries (
  id bigint generated always as identity primary key,
  journal_id uuid not null references river_finance.ledger_journals(id) on delete restrict,
  account_id uuid not null references river_finance.ledger_accounts(id) on delete restrict,
  direction text not null check (direction in ('debit','credit')),
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null default 'EUR',
  created_at timestamptz not null default now()
);
create index if not exists ledger_entries_journal_idx on river_finance.ledger_entries(journal_id);
create index if not exists ledger_entries_account_idx on river_finance.ledger_entries(account_id, created_at desc);

create table if not exists river_finance.provider_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  payment_intent_id uuid references river_finance.payment_intents(id) on delete restrict,
  signature_verified boolean not null default false,
  processed_at timestamptz,
  payload_redacted jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  unique(provider, provider_event_id)
);

insert into river_finance.ledger_accounts(code,name,account_type,currency) values
 ('psp_clearing_eur','Crediti verso PSP - EUR','asset','EUR'),
 ('seller_payable_eur','Debiti verso venditori - EUR','liability','EUR'),
 ('river_fees_eur','Commissioni RiverSpend - EUR','income','EUR'),
 ('refunds_payable_eur','Rimborsi da regolare - EUR','liability','EUR'),
 ('chargebacks_eur','Contestazioni e chargeback - EUR','expense','EUR')
on conflict (code) do nothing;

create or replace function river_finance.post_journal(
  p_source_type text,
  p_source_reference text,
  p_idempotency_key text,
  p_currency char(3),
  p_description text,
  p_lines jsonb,
  p_metadata jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = river_finance, public
as $$
declare
  v_journal_id uuid;
  v_debits numeric(18,2);
  v_credits numeric(18,2);
  v_count integer;
  v_line jsonb;
  v_account uuid;
  v_amount numeric(18,2);
  v_direction text;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'Idempotency key non valida';
  end if;
  if jsonb_typeof(p_lines) <> 'array' then raise exception 'Le righe contabili devono essere un array'; end if;
  select count(*),
         coalesce(sum((x->>'amount')::numeric) filter (where x->>'direction'='debit'),0),
         coalesce(sum((x->>'amount')::numeric) filter (where x->>'direction'='credit'),0)
    into v_count, v_debits, v_credits
    from jsonb_array_elements(p_lines) x;
  if v_count < 2 or v_debits <= 0 or v_debits <> v_credits then
    raise exception 'Scrittura non bilanciata: dare e avere devono coincidere';
  end if;

  insert into river_finance.ledger_journals(source_type,source_reference,idempotency_key,currency,description,metadata)
  values (p_source_type,p_source_reference,p_idempotency_key,p_currency,p_description,coalesce(p_metadata,'{}'::jsonb))
  on conflict (idempotency_key) do nothing
  returning id into v_journal_id;

  if v_journal_id is null then
    select id into v_journal_id from river_finance.ledger_journals where idempotency_key=p_idempotency_key;
    return v_journal_id;
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_account := (v_line->>'account_id')::uuid;
    v_amount := (v_line->>'amount')::numeric;
    v_direction := v_line->>'direction';
    if v_amount <= 0 or v_direction not in ('debit','credit') then raise exception 'Riga contabile non valida'; end if;
    if not exists (select 1 from river_finance.ledger_accounts where id=v_account and active and currency=p_currency) then
      raise exception 'Conto contabile inesistente, inattivo o con valuta diversa';
    end if;
    insert into river_finance.ledger_entries(journal_id,account_id,direction,amount,currency)
    values (v_journal_id,v_account,v_direction,v_amount,p_currency);
  end loop;
  return v_journal_id;
end;
$$;

revoke all on function river_finance.post_journal(text,text,text,char,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function river_finance.post_journal(text,text,text,char,text,jsonb,jsonb) to service_role;
revoke all on all tables in schema river_finance from public, anon, authenticated;
grant select,insert,update,delete on all tables in schema river_finance to service_role;
alter default privileges in schema river_finance revoke all on tables from public, anon, authenticated;
alter default privileges in schema river_finance grant select,insert,update,delete on tables to service_role;

-- Public-schema RPC boundary lets the server use PostgREST without exposing river_finance.
create or replace function public.rs_riverpay_list_intents(p_user_id uuid)
returns jsonb
language sql
security definer
set search_path = river_finance, public
as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
  from (
    select id,order_reference,purpose,provider,method,amount,currency,status,created_at,updated_at
    from river_finance.payment_intents
    where user_id=p_user_id
    order by created_at desc
    limit 25
  ) x;
$$;

create or replace function public.rs_riverpay_create_intent(
  p_user_id uuid,
  p_order_reference text,
  p_method text,
  p_amount numeric,
  p_currency char(3),
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = river_finance, public
as $$
declare v_intent river_finance.payment_intents;
begin
  if p_method not in ('card','prepaid','sepa_credit_transfer','sepa_instant','open_banking','wallet') then
    raise exception 'Metodo di pagamento non supportato';
  end if;
  if p_amount <= 0 or p_currency <> 'EUR' then raise exception 'Importo o valuta non validi'; end if;
  insert into river_finance.payment_intents(user_id,order_reference,purpose,provider,method,amount,currency,status,idempotency_key,metadata)
  values(p_user_id,p_order_reference,'shop_order','unselected',p_method,p_amount,p_currency,'created',p_idempotency_key,
    jsonb_build_object('provider_setup_required',true,'no_funds_moved',true))
  on conflict(idempotency_key) do update set updated_at=now()
  returning * into v_intent;
  return jsonb_build_object(
    'id',v_intent.id,'order_reference',v_intent.order_reference,'method',v_intent.method,
    'amount',v_intent.amount,'currency',v_intent.currency,'status',v_intent.status,'created_at',v_intent.created_at
  );
end;
$$;

revoke all on function public.rs_riverpay_list_intents(uuid) from public, anon, authenticated;
revoke all on function public.rs_riverpay_create_intent(uuid,text,text,numeric,char,text) from public, anon, authenticated;
grant execute on function public.rs_riverpay_list_intents(uuid) to service_role;
grant execute on function public.rs_riverpay_create_intent(uuid,text,text,numeric,char,text) to service_role;

create or replace function public.rs_riverbank_overview()
returns jsonb
language sql
security definer
set search_path = river_finance, public
as $$
  select jsonb_build_object(
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code',a.code,'name',a.name,'type',a.account_type,'currency',a.currency,
        'debits',coalesce(t.debits,0),'credits',coalesce(t.credits,0),
        'balance',case when a.account_type in ('asset','expense') then coalesce(t.debits,0)-coalesce(t.credits,0) else coalesce(t.credits,0)-coalesce(t.debits,0) end
      ) order by a.code)
      from river_finance.ledger_accounts a
      left join (
        select e.account_id,sum(e.amount) filter(where e.direction='debit') as debits,
               sum(e.amount) filter(where e.direction='credit') as credits
        from river_finance.ledger_entries e
        join river_finance.ledger_journals j on j.id=e.journal_id and j.status='posted'
        group by e.account_id
      ) t on t.account_id=a.id
      where a.active
    ),'[]'::jsonb),
    'journal_count',(select count(*) from river_finance.ledger_journals where status='posted'),
    'entry_count',(select count(*) from river_finance.ledger_entries),
    'note','Registro contabile interno: non equivale a fondi depositati o custoditi.'
  );
$$;

revoke all on function public.rs_riverbank_overview() from public, anon, authenticated;
grant execute on function public.rs_riverbank_overview() to service_role;
