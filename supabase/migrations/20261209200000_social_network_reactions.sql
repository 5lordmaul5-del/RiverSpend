-- RiverSpend Social Network: typed reactions while preserving existing likes.
alter table public.rs_social_likes
  add column if not exists reaction text not null default 'like';

alter table public.rs_social_likes
  drop constraint if exists rs_social_likes_reaction_check;
alter table public.rs_social_likes
  add constraint rs_social_likes_reaction_check
  check (reaction in ('like', 'love', 'laugh', 'wow', 'sad', 'hug', 'star'));

drop policy if exists "Social users update own reaction" on public.rs_social_likes;
create policy "Social users update own reaction"
  on public.rs_social_likes
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant update (reaction) on public.rs_social_likes to authenticated;
