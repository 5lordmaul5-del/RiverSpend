-- REVIEW-ONLY SQL CONTRACT.
-- Do not apply directly to a live project from this file.
-- Create the official migration with: supabase migration new riverlive_room_persistence
-- Then copy/review this SQL into that generated migration and test locally first.

create table if not exists public.riverlive_rooms (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enforce one active meeting per group even when two clients start simultaneously.
create unique index if not exists riverlive_rooms_one_active_per_conversation_uidx
  on public.riverlive_rooms (conversation_id)
  where status = 'active';

create index if not exists riverlive_rooms_conversation_active_idx
  on public.riverlive_rooms (conversation_id, created_at desc)
  where status = 'active';

create table if not exists public.riverlive_room_participants (
  room_id uuid not null references public.riverlive_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  member_role text not null check (member_role in ('owner', 'admin', 'member')),
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (room_id, user_id)
);

create index if not exists riverlive_room_participants_active_idx
  on public.riverlive_room_participants (room_id, joined_at)
  where left_at is null;

alter table public.riverlive_rooms enable row level security;
alter table public.riverlive_room_participants enable row level security;

revoke all on public.riverlive_rooms from anon, authenticated;
revoke all on public.riverlive_room_participants from anon, authenticated;
grant all on public.riverlive_rooms to service_role;
grant all on public.riverlive_room_participants to service_role;

-- Functions are SECURITY INVOKER and callable only by the trusted backend service role.
create or replace function public.riverlive_create_room(p_conversation_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_room public.riverlive_rooms;
begin
  if p_user_id is null or p_conversation_id is null then
    raise exception 'invalid_arguments';
  end if;

  if not exists (
    select 1 from public.rs_chat_conversations c
    where c.id = p_conversation_id and c.conversation_type = 'group'
  ) then raise exception 'group_not_found'; end if;

  select m.member_role into v_role
  from public.rs_chat_conversation_members m
  where m.conversation_id = p_conversation_id
    and m.user_id = p_user_id and m.left_at is null;

  if not found then raise exception 'not_active_group_member'; end if;

  -- The partial unique index serializes concurrent creators for this group.
  insert into public.riverlive_rooms (conversation_id, created_by)
  values (p_conversation_id, p_user_id)
  on conflict (conversation_id) where status = 'active' do nothing
  returning * into v_room;

  if not found then
    select * into v_room
    from public.riverlive_rooms
    where conversation_id = p_conversation_id and status = 'active'
    order by created_at desc
    limit 1
    for update;
    if not found then raise exception 'room_creation_conflict'; end if;
    -- A concurrent caller joins the room that won the race instead of
    -- creating a second active meeting.
    return public.riverlive_join_room(v_room.id, p_user_id, 32);
  end if;

  insert into public.riverlive_room_participants (room_id, user_id, member_role)
  values (v_room.id, p_user_id, 'owner');

  return public.riverlive_get_room(v_room.id);
end;
$$;

create or replace function public.riverlive_join_room(p_room_id uuid, p_user_id uuid, p_max_participants integer default 32)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_room public.riverlive_rooms;
  v_role text;
  v_count integer;
begin
  if p_max_participants < 2 or p_max_participants > 500 then raise exception 'invalid_capacity'; end if;
  select * into v_room from public.riverlive_rooms where id = p_room_id and status = 'active' for update;
  if not found then raise exception 'room_not_found'; end if;

  if not exists (
    select 1 from public.rs_chat_conversation_members m
    where m.conversation_id = v_room.conversation_id
      and m.user_id = p_user_id and m.left_at is null
  ) then raise exception 'not_active_group_member'; end if;

  select count(*) into v_count from public.riverlive_room_participants
  where room_id = p_room_id and left_at is null;
  if not exists (
    select 1 from public.riverlive_room_participants
    where room_id = p_room_id and user_id = p_user_id and left_at is null
  ) and v_count >= p_max_participants then raise exception 'room_full'; end if;

  select m.member_role into v_role
  from public.rs_chat_conversation_members m
  where m.conversation_id = v_room.conversation_id
    and m.user_id = p_user_id and m.left_at is null;

  insert into public.riverlive_room_participants (room_id, user_id, member_role, muted, joined_at, left_at)
  values (p_room_id, p_user_id, case when v_role in ('owner','admin') then 'admin' else 'member' end, false, now(), null)
  on conflict (room_id, user_id) do update
    set member_role = case when public.riverlive_room_participants.member_role = 'owner' then 'owner' else excluded.member_role end, muted = false, joined_at = now(), last_seen_at = now(), left_at = null;

  return public.riverlive_get_room(p_room_id);
end;
$$;

create or replace function public.riverlive_leave_room(p_room_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_room public.riverlive_rooms;
  v_role text;
begin
  select * into v_room from public.riverlive_rooms where id = p_room_id and status = 'active' for update;
  if not found then raise exception 'room_not_found'; end if;

  select member_role into v_role from public.riverlive_room_participants
  where room_id = p_room_id and user_id = p_user_id and left_at is null;
  if not found then raise exception 'not_a_participant'; end if;

  if v_role = 'owner' then
    update public.riverlive_rooms set status = 'closed', updated_at = now() where id = p_room_id;
    update public.riverlive_room_participants set left_at = now() where room_id = p_room_id and left_at is null;
    return jsonb_build_object('closed', true, 'roomId', p_room_id);
  end if;

  update public.riverlive_room_participants set left_at = now()
  where room_id = p_room_id and user_id = p_user_id and left_at is null;
  return jsonb_build_object('closed', false, 'room', public.riverlive_get_room(p_room_id));
end;
$$;

create or replace function public.riverlive_touch_participant(p_room_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $riverlive_touch$
declare
  v_room public.riverlive_rooms;
  v_updated integer;
begin
  -- Serialize heartbeat renewal with stale cleanup, join and leave by locking
  -- the room row first. This prevents a just-arrived heartbeat being expired.
  select * into v_room
  from public.riverlive_rooms
  where id = p_room_id and status = 'active'
  for update;
  if not found then raise exception 'room_not_found'; end if;

  update public.riverlive_room_participants p
  set last_seen_at = now()
  where p.room_id = p_room_id
    and p.user_id = p_user_id
    and p.left_at is null;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then raise exception 'not_a_participant'; end if;
  return public.riverlive_get_room(p_room_id);
end;
$riverlive_touch$;

create or replace function public.riverlive_set_muted(p_room_id uuid, p_actor_id uuid, p_target_id uuid, p_muted boolean)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_actor_role text;
  v_target_role text;
begin
  if p_muted is null then raise exception 'invalid_muted_value'; end if;
  select member_role into v_actor_role from public.riverlive_room_participants
  where room_id = p_room_id and user_id = p_actor_id and left_at is null;
  if not found or v_actor_role not in ('owner', 'admin') then raise exception 'forbidden'; end if;

  select member_role into v_target_role from public.riverlive_room_participants
  where room_id = p_room_id and user_id = p_target_id and left_at is null;
  if not found or v_target_role = 'owner' or (v_actor_role = 'admin' and v_target_role = 'admin') then
    raise exception 'forbidden';
  end if;

  update public.riverlive_room_participants set muted = p_muted
  where room_id = p_room_id and user_id = p_target_id;
  return public.riverlive_get_room(p_room_id);
end;
$$;

create or replace function public.riverlive_get_room(p_room_id uuid)
returns jsonb
language sql
security invoker
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'roomId', r.id, 'conversationId', r.conversation_id,
    'createdAt', r.created_at, 'status', r.status,
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', p.user_id, 'role', p.member_role, 'muted', p.muted
      ) order by p.joined_at)
      from public.riverlive_room_participants p
      where p.room_id = r.id and p.left_at is null
    ), '[]'::jsonb)
  )
  from public.riverlive_rooms r where r.id = p_room_id;
$$;

-- Presence lease cleanup is performed transactionally when an authenticated
-- group member looks up the active room. Three missed 20s heartbeats plus buffer.
create or replace function public.riverlive_find_active_room(
  p_conversation_id uuid,
  p_user_id uuid,
  p_grace_seconds integer default 90
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $riverlive_presence$
declare
  v_room public.riverlive_rooms;
begin
  if p_conversation_id is null or p_user_id is null then
    raise exception 'invalid_arguments';
  end if;
  if p_grace_seconds < 60 or p_grace_seconds > 600 then
    raise exception 'invalid_grace_period';
  end if;
  if not exists (
    select 1 from public.rs_chat_conversation_members m
    join public.rs_chat_conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation_id
      and m.user_id = p_user_id and m.left_at is null
      and c.conversation_type = 'group'
  ) then raise exception 'not_active_group_member'; end if;

  select * into v_room
  from public.riverlive_rooms
  where conversation_id = p_conversation_id and status = 'active'
  order by created_at desc
  limit 1
  for update;
  if not found then return null; end if;

  update public.riverlive_room_participants
  set left_at = now()
  where room_id = v_room.id
    and left_at is null
    and last_seen_at < now() - make_interval(secs => p_grace_seconds);

  if not exists (
    select 1 from public.riverlive_room_participants
    where room_id = v_room.id and left_at is null
  ) then
    update public.riverlive_rooms
    set status = 'closed', updated_at = now()
    where id = v_room.id and status = 'active';
    return null;
  end if;

  return public.riverlive_get_room(v_room.id);
end;
$riverlive_presence$;

revoke all on function public.riverlive_find_active_room(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.riverlive_create_room(uuid, uuid) from public, anon, authenticated;
revoke all on function public.riverlive_join_room(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.riverlive_leave_room(uuid, uuid) from public, anon, authenticated;
revoke all on function public.riverlive_set_muted(uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.riverlive_touch_participant(uuid, uuid) from public, anon, authenticated;
revoke all on function public.riverlive_get_room(uuid) from public, anon, authenticated;
grant execute on function public.riverlive_find_active_room(uuid, uuid, integer) to service_role;
grant execute on function public.riverlive_create_room(uuid, uuid) to service_role;
grant execute on function public.riverlive_join_room(uuid, uuid, integer) to service_role;
grant execute on function public.riverlive_leave_room(uuid, uuid) to service_role;
grant execute on function public.riverlive_set_muted(uuid, uuid, uuid, boolean) to service_role;
grant execute on function public.riverlive_touch_participant(uuid, uuid) to service_role;
grant execute on function public.riverlive_get_room(uuid) to service_role;
