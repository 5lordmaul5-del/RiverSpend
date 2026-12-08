-- Event Days product metadata: additive and safe for existing listings.
alter table public.products
  add column if not exists event_days text[] not null default '{}'::text[];

create index if not exists products_event_days_gin_idx
  on public.products using gin (event_days);

comment on column public.products.event_days is
  'RiverSpendShop Event Days identifiers selected by the seller.';
