-- ScrollChat external link sharing.
-- Apply through the reviewed deployment migration process; this file does not alter a live database by itself.
create table if not exists public.rs_scrollchat_shared_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (char_length(url) between 8 and 2048),
  platform text not null default 'Web' check (char_length(platform) between 1 and 120),
  caption text not null default '' check (char_length(caption) <= 500),
  created_at timestamptz not null default now(),
  constraint rs_scrollchat_shared_links_http_url check (url ~* '^https?://')
);

alter table public.rs_scrollchat_shared_links enable row level security;

drop policy if exists "ScrollChat shared links are publicly readable" on public.rs_scrollchat_shared_links;
create policy "ScrollChat shared links are publicly readable"
  on public.rs_scrollchat_shared_links for select
  to anon, authenticated using (true);

drop policy if exists "ScrollChat users share links as themselves" on public.rs_scrollchat_shared_links;
create policy "ScrollChat users share links as themselves"
  on public.rs_scrollchat_shared_links for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "ScrollChat users delete their own shared links" on public.rs_scrollchat_shared_links;
create policy "ScrollChat users delete their own shared links"
  on public.rs_scrollchat_shared_links for delete
  to authenticated using (auth.uid() = user_id);

grant select on public.rs_scrollchat_shared_links to anon, authenticated;
grant insert, delete on public.rs_scrollchat_shared_links to authenticated;

create index if not exists rs_scrollchat_shared_links_created_at_idx
  on public.rs_scrollchat_shared_links (created_at desc);
create index if not exists rs_scrollchat_shared_links_user_created_idx
  on public.rs_scrollchat_shared_links (user_id, created_at desc);
