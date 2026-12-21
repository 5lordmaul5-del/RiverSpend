-- Multiple emoji reactions, one reaction per user and post.
-- Existing likes are preserved as the default "like" reaction.
alter table public.rs_scrollchat_likes
  add column if not exists reaction_type text not null default 'like';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rs_scrollchat_likes_reaction_type_check') then
    alter table public.rs_scrollchat_likes
      add constraint rs_scrollchat_likes_reaction_type_check
      check (reaction_type in ('like','love','laugh','angry','annoyed','clap','handshake','heart_eyes','wow','sad','fire','celebrate'));
  end if;
end $$;
create index if not exists rs_scrollchat_likes_post_reaction_idx
  on public.rs_scrollchat_likes (post_id, reaction_type);

alter table public.rs_social_likes
  add column if not exists reaction_type text not null default 'like';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rs_social_likes_reaction_type_check') then
    alter table public.rs_social_likes
      add constraint rs_social_likes_reaction_type_check
      check (reaction_type in ('like','love','laugh','angry','annoyed','clap','handshake','heart_eyes','wow','sad','fire','celebrate'));
  end if;
end $$;
create index if not exists rs_social_likes_post_reaction_idx
  on public.rs_social_likes (post_id, reaction_type);
