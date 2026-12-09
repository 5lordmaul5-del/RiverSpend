-- Private bookmarks for ScrollChat video posts.
create table if not exists public.rs_scrollchat_saved_videos (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.rs_scrollchat_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.rs_scrollchat_saved_videos enable row level security;
drop policy if exists "Users read own saved ScrollChat videos" on public.rs_scrollchat_saved_videos;
create policy "Users read own saved ScrollChat videos"
  on public.rs_scrollchat_saved_videos for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Users save own ScrollChat video bookmarks" on public.rs_scrollchat_saved_videos;
create policy "Users save own ScrollChat video bookmarks"
  on public.rs_scrollchat_saved_videos for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.rs_scrollchat_posts p
      where p.id = post_id and p.media_type = 'video'
    )
  );
drop policy if exists "Users remove own ScrollChat video bookmarks" on public.rs_scrollchat_saved_videos;
create policy "Users remove own ScrollChat video bookmarks"
  on public.rs_scrollchat_saved_videos for delete to authenticated
  using (auth.uid() = user_id);
grant select, insert, delete on public.rs_scrollchat_saved_videos to authenticated;
