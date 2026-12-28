-- ScrollChat: profili attivi per tutti, chat, mi piace, notifiche funzionanti.
-- Include due migration gia' nel repo ma mai applicate in produzione
-- (background_url profilo e tabella impostazioni utente), in forma idempotente.

-- 1) Sfondo profilo (20261219090000, mai applicata)
alter table public.rs_scrollchat_profiles
  add column if not exists background_url text;

-- 2) Impostazioni utente (20261219100000 + 20261219110000, mai applicate)
create table if not exists public.rs_scrollchat_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint rs_scrollchat_user_settings_preferences_object check (jsonb_typeof(preferences) = 'object')
);
alter table public.rs_scrollchat_user_settings enable row level security;
drop policy if exists "Users read their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users read their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');
drop policy if exists "Users insert their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users insert their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for insert to authenticated
  with check ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');
drop policy if exists "Users update their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users update their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for update to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true')
  with check ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');
grant select, insert, update on public.rs_scrollchat_user_settings to authenticated;

-- 3) Handle unico senza distinzione maiuscole/minuscole (niente doppioni Mario/mario)
create unique index if not exists rs_scrollchat_profiles_handle_lower_key
  on public.rs_scrollchat_profiles (lower(handle));

-- 4) Profilo ScrollChat per ogni account RiverSpend esistente senza profilo.
-- Nome pubblico dal profilo core se presente; handle tecnico unico.
insert into public.rs_scrollchat_profiles (user_id, handle, display_name, bio, avatar_url, updated_at)
select u.id,
       'membro_' || substr(replace(u.id::text, '-', ''), 1, 12),
       left(coalesce(nullif(trim(p.display_name), ''), nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'name'), ''), 'Membro RiverSpend'), 40),
       '',
       nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
       now()
from auth.users u
left join public.profiles p on p.id = u.id
where coalesce(u.is_anonymous, false) = false
on conflict (user_id) do nothing;

-- 5) Notifiche: segna-lette possibile, tipo messaggio, creazione automatica
alter table public.rs_scrollchat_notifications
  drop constraint if exists rs_scrollchat_notifications_kind_check;
alter table public.rs_scrollchat_notifications
  add constraint rs_scrollchat_notifications_kind_check
  check (kind = any (array['like', 'follow', 'comment', 'message']));

drop policy if exists "Users update their own notifications" on public.rs_scrollchat_notifications;
create policy "Users update their own notifications"
  on public.rs_scrollchat_notifications for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
grant select, update on public.rs_scrollchat_notifications to authenticated;

create or replace function public.rs_scrollchat_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user uuid;
  notify_kind text;
  entity uuid;
begin
  if tg_table_name = 'rs_scrollchat_likes' then
    select user_id into target_user from public.rs_scrollchat_posts where id = new.post_id;
    notify_kind := 'like'; entity := new.post_id;
    if target_user is null or target_user = new.user_id then return new; end if;
    insert into public.rs_scrollchat_notifications (user_id, actor_id, kind, entity_id)
    values (target_user, new.user_id, notify_kind, entity);
  elsif tg_table_name = 'rs_scrollchat_comments' then
    select user_id into target_user from public.rs_scrollchat_posts where id = new.post_id;
    notify_kind := 'comment'; entity := new.post_id;
    if target_user is null or target_user = new.user_id then return new; end if;
    insert into public.rs_scrollchat_notifications (user_id, actor_id, kind, entity_id)
    values (target_user, new.user_id, notify_kind, entity);
  elsif tg_table_name = 'rs_scrollchat_follows' then
    insert into public.rs_scrollchat_notifications (user_id, actor_id, kind, entity_id)
    values (new.following_id, new.follower_id, 'follow', null);
  elsif tg_table_name = 'rs_scrollchat_messages' then
    insert into public.rs_scrollchat_notifications (user_id, actor_id, kind, entity_id)
    values (new.recipient_id, new.sender_id, 'message', new.id);
  end if;
  return new;
end;
$$;
revoke all on function public.rs_scrollchat_notify() from public, anon, authenticated;

drop trigger if exists rs_scrollchat_notify_like on public.rs_scrollchat_likes;
create trigger rs_scrollchat_notify_like
  after insert on public.rs_scrollchat_likes
  for each row execute function public.rs_scrollchat_notify();
drop trigger if exists rs_scrollchat_notify_comment on public.rs_scrollchat_comments;
create trigger rs_scrollchat_notify_comment
  after insert on public.rs_scrollchat_comments
  for each row execute function public.rs_scrollchat_notify();
drop trigger if exists rs_scrollchat_notify_follow on public.rs_scrollchat_follows;
create trigger rs_scrollchat_notify_follow
  after insert on public.rs_scrollchat_follows
  for each row execute function public.rs_scrollchat_notify();
drop trigger if exists rs_scrollchat_notify_message on public.rs_scrollchat_messages;
create trigger rs_scrollchat_notify_message
  after insert on public.rs_scrollchat_messages
  for each row execute function public.rs_scrollchat_notify();

-- 6) Blocchi rispettati in chat e nei seguiti
drop policy if exists "Users send ScrollChat messages as themselves" on public.rs_scrollchat_messages;
create policy "Users send ScrollChat messages as themselves"
  on public.rs_scrollchat_messages for insert to authenticated
  with check (
    auth.uid() = sender_id and sender_id <> recipient_id
    and not exists (
      select 1 from public.rs_scrollchat_blocks b
      where (b.blocker_id = recipient_id and b.blocked_id = sender_id)
         or (b.blocker_id = sender_id and b.blocked_id = recipient_id)
    )
  );
drop policy if exists "Users follow as themselves" on public.rs_scrollchat_follows;
create policy "Users follow as themselves"
  on public.rs_scrollchat_follows for insert to authenticated
  with check (
    auth.uid() = follower_id and follower_id <> following_id
    and not exists (
      select 1 from public.rs_scrollchat_blocks b
      where (b.blocker_id = following_id and b.blocked_id = follower_id)
         or (b.blocker_id = follower_id and b.blocked_id = following_id)
    )
  );

-- 7) Realtime per le notifiche (i messaggi erano gia' nella pubblicazione)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'rs_scrollchat_notifications'
  ) then
    alter publication supabase_realtime add table public.rs_scrollchat_notifications;
  end if;
end $$;
