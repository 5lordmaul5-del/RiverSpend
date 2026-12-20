-- RiverSSearch: private crawler registry, durable queue and searchable document index.
-- Review and apply deliberately; this migration is not executed by the application.
create extension if not exists pgcrypto;

create table if not exists public.rs_riverssearch_sources (
  id uuid primary key default gen_random_uuid(),
  host text not null unique,
  enabled boolean not null default false,
  crawl_interval_minutes integer not null default 1440
    check (crawl_interval_minutes between 60 and 43200),
  max_pages_per_day integer not null default 100
    check (max_pages_per_day between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rs_riverssearch_sources_host_format
    check (host = lower(host) and host !~ '[/@:[:space:]]')
);

create table if not exists public.rs_riverssearch_crawl_jobs (
  id bigint generated always as identity primary key,
  source_id uuid not null references public.rs_riverssearch_sources(id) on delete cascade,
  url text not null,
  status text not null default 'queued'
    check (status in ('queued','running','done','failed','skipped')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_run_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, url)
);

create index if not exists rs_riverssearch_jobs_ready_idx
  on public.rs_riverssearch_crawl_jobs (next_run_at, id)
  where status = 'queued';

create table if not exists public.rs_riverssearch_documents (
  id bigint generated always as identity primary key,
  source_id uuid not null references public.rs_riverssearch_sources(id) on delete cascade,
  canonical_url text not null unique,
  title text not null default '',
  description text not null default '',
  language text not null default '',
  body_text text not null default '',
  content_fingerprint text not null,
  crawled_at timestamptz not null default now(),
  http_status integer,
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(body_text, '')), 'C')
  ) stored
);

create index if not exists rs_riverssearch_documents_search_idx
  on public.rs_riverssearch_documents using gin (search_vector);
create index if not exists rs_riverssearch_documents_source_idx
  on public.rs_riverssearch_documents (source_id, crawled_at desc);

create or replace function public.rs_riverssearch_query(
  p_query text,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  canonical_url text,
  title text,
  description text,
  language text,
  crawled_at timestamptz,
  rank real
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    d.canonical_url,
    d.title,
    d.description,
    d.language,
    d.crawled_at,
    ts_rank_cd(d.search_vector, websearch_to_tsquery('simple', left(coalesce(p_query, ''), 256))) as rank
  from public.rs_riverssearch_documents d
  where length(trim(coalesce(p_query, ''))) > 0
    and d.search_vector @@ websearch_to_tsquery('simple', left(p_query, 256))
  order by rank desc, d.crawled_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;

create index if not exists rs_riverssearch_documents_search_idx
  on public.rs_riverssearch_documents using gin (search_vector);
create index if not exists rs_riverssearch_documents_source_idx
  on public.rs_riverssearch_documents (source_id, crawled_at desc);

alter table public.rs_riverssearch_sources enable row level security;
alter table public.rs_riverssearch_crawl_jobs enable row level security;
alter table public.rs_riverssearch_documents enable row level security;

-- No client-facing policies: browser/anon/authenticated roles cannot read or mutate
-- crawler configuration, queue state or indexed content. Server-side service role only.
revoke all on public.rs_riverssearch_sources from anon, authenticated;
revoke all on public.rs_riverssearch_crawl_jobs from anon, authenticated;
revoke all on public.rs_riverssearch_documents from anon, authenticated;
revoke all on function public.rs_riverssearch_query(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rs_riverssearch_query(text, integer, integer) to service_role;
