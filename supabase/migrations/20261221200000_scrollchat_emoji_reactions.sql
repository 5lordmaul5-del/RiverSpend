-- Multiple emoji reactions for ScrollChat, one per user and post.
-- Existing likes are preserved as the default "like" reaction.
alter table public.rs_scrollchat_likes
  add column if not exists reaction_type text not null default 'like';

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'rs_scrollchat_likes_reaction_type_check'
      and conrelid = 'public.rs_scrollchat_likes'::regclass
  ) then
    alter table public.rs_scrollchat_likes
      add constraint rs_scrollchat_likes_reaction_type_check
      check (reaction_type in ('like','love','laugh','angry','annoyed','clap','handshake','heart_eyes','wow','sad','fire','celebrate'));
  end if;
end $$;

create index if not exists rs_scrollchat_likes_post_reaction_idx
  on public.rs_scrollchat_likes (post_id, reaction_type);

-- Allow each authenticated user to change only their own reaction row.
drop policy if exists "Users can update own ScrollChat reactions" on public.rs_scrollchat_likes;
create policy "Users can update own ScrollChat reactions"
  on public.rs_scrollchat_likes for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
