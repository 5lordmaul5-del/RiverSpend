-- RiveЯ owned web index: content is stored and searched in RiverSpend's database.
create extension if not exists pg_trgm;

create table if not exists public.rivery_web_documents (
  id bigint generated always as identity primary key,
  url text not null unique,
  canonical_url text,
  domain text not null,
  title text not null default '',
  description text not null default '',
  content text not null default '',
  language text not null default 'it',
  http_status integer,
  crawled_at timestamptz not null default now(),
  content_hash text not null,
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(content,'')), 'C')
  ) stored
);
create index if not exists rivery_web_documents_search_idx
  on public.rivery_web_documents using gin(search_vector);
create index if not exists rivery_web_documents_domain_idx
  on public.rivery_web_documents(domain);
create index if not exists rivery_web_documents_crawled_idx
  on public.rivery_web_documents(crawled_at desc);
alter table public.rivery_web_documents enable row level security;
revoke all on public.rivery_web_documents from anon, authenticated;

create or replace function public.rivery_search_documents(search_query text, result_limit integer default 10)
returns table(title text, url text, description text, domain text, crawled_at timestamptz, rank real)
language sql stable security definer set search_path = public, pg_temp
as $$
  with q as (select websearch_to_tsquery('simple', left(coalesce(search_query,''),180)) as ts)
  select d.title, d.url, d.description, d.domain, d.crawled_at,
         ts_rank_cd(d.search_vector, q.ts) as rank
  from public.rivery_web_documents d cross join q
  where q.ts <> ''::tsquery and d.search_vector @@ q.ts
  order by rank desc, d.crawled_at desc
  limit greatest(1, least(coalesce(result_limit,10),20));
$$;
revoke all on function public.rivery_search_documents(text,integer) from public, anon, authenticated;
grant execute on function public.rivery_search_documents(text,integer) to service_role;
