-- ScrollChat profile photo and safe append-to-existing-Reel support.
alter table public.rs_scrollchat_profiles
  add column if not exists avatar_url text;

-- Restrict client-side post updates to the media list and timestamp only.
revoke update on table public.rs_scrollchat_posts from authenticated;
grant update (media_paths, updated_at) on public.rs_scrollchat_posts to authenticated;

drop policy if exists "ScrollChat users append media to their own posts" on public.rs_scrollchat_posts;
create policy "ScrollChat users append media to their own posts"
  on public.rs_scrollchat_posts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
