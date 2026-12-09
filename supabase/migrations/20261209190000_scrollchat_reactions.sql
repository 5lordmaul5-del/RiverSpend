-- ScrollChat reactions: preserve existing likes as the default reaction.
alter table public.rs_scrollchat_likes
  add column if not exists reaction text not null default 'like';

alter table public.rs_scrollchat_likes
  drop constraint if exists rs_scrollchat_likes_reaction_check;
alter table public.rs_scrollchat_likes
  add constraint rs_scrollchat_likes_reaction_check
  check (reaction in ('like', 'love', 'laugh', 'wow', 'sad', 'hug', 'star'));

drop policy if exists "Users change own ScrollChat reaction" on public.rs_scrollchat_likes;
create policy "Users change own ScrollChat reaction"
  on public.rs_scrollchat_likes
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant update (reaction) on public.rs_scrollchat_likes to authenticated;
