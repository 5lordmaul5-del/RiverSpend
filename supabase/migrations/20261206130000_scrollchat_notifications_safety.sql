-- ScrollChat notifications, blocks and moderation reports.
create table if not exists public.rs_scrollchat_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint rs_scrollchat_no_self_block check (blocker_id <> blocked_id)
);
create table if not exists public.rs_scrollchat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_user_id uuid references auth.users(id) on delete set null,
  post_id uuid references public.rs_scrollchat_posts(id) on delete set null,
  reason text not null check (char_length(reason) between 3 and 300),
  status text not null default 'pending' check (status in ('pending','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  constraint rs_scrollchat_report_has_target check (target_user_id is not null or post_id is not null)
);
create table if not exists public.rs_scrollchat_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('like','follow','comment')),
  entity_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists rs_scrollchat_notifications_user_created_idx on public.rs_scrollchat_notifications(user_id, created_at desc);
alter table public.rs_scrollchat_blocks enable row level security;
alter table public.rs_scrollchat_reports enable row level security;
alter table public.rs_scrollchat_notifications enable row level security;
drop policy if exists "Users manage their own blocks" on public.rs_scrollchat_blocks;
create policy "Users read their own blocks" on public.rs_scrollchat_blocks for select to authenticated using (auth.uid() = blocker_id);
create policy "Users create their own blocks" on public.rs_scrollchat_blocks for insert to authenticated with check (auth.uid() = blocker_id and blocker_id <> blocked_id);
create policy "Users remove their own blocks" on public.rs_scrollchat_blocks for delete to authenticated using (auth.uid() = blocker_id);
drop policy if exists "Users submit their own reports" on public.rs_scrollchat_reports;
create policy "Users submit their own reports" on public.rs_scrollchat_reports for insert to authenticated with check (auth.uid() = reporter_id);
create policy "Users read their own reports" on public.rs_scrollchat_reports for select to authenticated using (auth.uid() = reporter_id);
drop policy if exists "Users read their own notifications" on public.rs_scrollchat_notifications;
create policy "Users read their own notifications" on public.rs_scrollchat_notifications for select to authenticated using (auth.uid() = user_id);
grant select, insert, delete on public.rs_scrollchat_blocks to authenticated;
grant select, insert on public.rs_scrollchat_reports to authenticated;
grant select on public.rs_scrollchat_notifications to authenticated;
create or replace function public.rs_scrollchat_notify_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.follower_id <> new.following_id then
    insert into public.rs_scrollchat_notifications(user_id, actor_id, kind, entity_id)
    values(new.following_id, new.follower_id, 'follow', new.follower_id);
  end if;
  return new;
end; $$;
drop trigger if exists rs_scrollchat_follow_notification on public.rs_scrollchat_follows;
create trigger rs_scrollchat_follow_notification after insert on public.rs_scrollchat_follows for each row execute function public.rs_scrollchat_notify_follow();
create or replace function public.rs_scrollchat_notify_like() returns trigger language plpgsql security definer set search_path = public as $$
declare post_owner uuid;
begin
  select user_id into post_owner from public.rs_scrollchat_posts where id = new.post_id;
  if post_owner is not null and post_owner <> new.user_id then
    insert into public.rs_scrollchat_notifications(user_id, actor_id, kind, entity_id)
    values(post_owner, new.user_id, 'like', new.post_id);
  end if;
  return new;
end; $$;
drop trigger if exists rs_scrollchat_like_notification on public.rs_scrollchat_likes;
create trigger rs_scrollchat_like_notification after insert on public.rs_scrollchat_likes for each row execute function public.rs_scrollchat_notify_like();
create or replace function public.rs_scrollchat_notify_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare post_owner uuid;
begin
  select user_id into post_owner from public.rs_scrollchat_posts where id = new.post_id;
  if post_owner is not null and post_owner <> new.user_id then
    insert into public.rs_scrollchat_notifications(user_id, actor_id, kind, entity_id)
    values(post_owner, new.user_id, 'comment', new.post_id);
  end if;
  return new;
end; $$;
drop trigger if exists rs_scrollchat_comment_notification on public.rs_scrollchat_comments;
create trigger rs_scrollchat_comment_notification after insert on public.rs_scrollchat_comments for each row execute function public.rs_scrollchat_notify_comment();
