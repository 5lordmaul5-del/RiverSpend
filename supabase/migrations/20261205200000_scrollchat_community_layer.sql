-- ScrollChat community layer: public profiles, follows, reactions and comments.
create table if not exists public.rs_scrollchat_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.rs_scrollchat_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint rs_scrollchat_no_self_follow check (follower_id <> following_id)
);
create table if not exists public.rs_scrollchat_likes (
  post_id uuid not null references public.rs_scrollchat_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table if not exists public.rs_scrollchat_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.rs_scrollchat_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists rs_scrollchat_follows_following_idx on public.rs_scrollchat_follows(following_id);
create index if not exists rs_scrollchat_likes_post_idx on public.rs_scrollchat_likes(post_id);
create index if not exists rs_scrollchat_comments_post_created_idx on public.rs_scrollchat_comments(post_id, created_at desc);

alter table public.rs_scrollchat_profiles enable row level security;
alter table public.rs_scrollchat_follows enable row level security;
alter table public.rs_scrollchat_likes enable row level security;
alter table public.rs_scrollchat_comments enable row level security;

drop policy if exists "ScrollChat profiles are public" on public.rs_scrollchat_profiles;
create policy "ScrollChat profiles are public" on public.rs_scrollchat_profiles for select to anon, authenticated using (true);
drop policy if exists "Users create own ScrollChat profile" on public.rs_scrollchat_profiles;
create policy "Users create own ScrollChat profile" on public.rs_scrollchat_profiles for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update own ScrollChat profile" on public.rs_scrollchat_profiles;
create policy "Users update own ScrollChat profile" on public.rs_scrollchat_profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "ScrollChat follows are public" on public.rs_scrollchat_follows;
create policy "ScrollChat follows are public" on public.rs_scrollchat_follows for select to anon, authenticated using (true);
drop policy if exists "Users follow as themselves" on public.rs_scrollchat_follows;
create policy "Users follow as themselves" on public.rs_scrollchat_follows for insert to authenticated with check (auth.uid() = follower_id and follower_id <> following_id);
drop policy if exists "Users unfollow as themselves" on public.rs_scrollchat_follows;
create policy "Users unfollow as themselves" on public.rs_scrollchat_follows for delete to authenticated using (auth.uid() = follower_id);

drop policy if exists "ScrollChat likes are public" on public.rs_scrollchat_likes;
create policy "ScrollChat likes are public" on public.rs_scrollchat_likes for select to anon, authenticated using (true);
drop policy if exists "Users like as themselves" on public.rs_scrollchat_likes;
create policy "Users like as themselves" on public.rs_scrollchat_likes for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users remove own likes" on public.rs_scrollchat_likes;
create policy "Users remove own likes" on public.rs_scrollchat_likes for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "ScrollChat comments are public" on public.rs_scrollchat_comments;
create policy "ScrollChat comments are public" on public.rs_scrollchat_comments for select to anon, authenticated using (true);
drop policy if exists "Users comment as themselves" on public.rs_scrollchat_comments;
create policy "Users comment as themselves" on public.rs_scrollchat_comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users delete own comments" on public.rs_scrollchat_comments;
create policy "Users delete own comments" on public.rs_scrollchat_comments for delete to authenticated using (auth.uid() = user_id);

grant select on public.rs_scrollchat_profiles, public.rs_scrollchat_follows, public.rs_scrollchat_likes, public.rs_scrollchat_comments to anon, authenticated;
grant insert, update on public.rs_scrollchat_profiles to authenticated;
grant select, insert, delete on public.rs_scrollchat_follows, public.rs_scrollchat_likes, public.rs_scrollchat_comments to authenticated;
