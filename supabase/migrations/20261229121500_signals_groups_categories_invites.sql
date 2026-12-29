-- SpaceSignals groups: categories, real-account members and revocable invites.
-- Additive only: no messages, conversations, members or E2EE keys are deleted.

alter table public.rs_chat_conversations
  add column if not exists group_category text not null default 'altro',
  add column if not exists group_description text not null default '';

alter table public.rs_chat_conversations
  drop constraint if exists rs_chat_conversations_group_category_check;
alter table public.rs_chat_conversations
  add constraint rs_chat_conversations_group_category_check
  check (group_category in ('scuola','sport','lavoro','ufficio','famiglia','amici','community','altro'));

create table if not exists public.rs_chat_group_invites (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  max_uses integer not null default 20 check (max_uses between 1 and 100),
  uses integer not null default 0 check (uses >= 0),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists rs_chat_group_invites_conversation_idx
  on public.rs_chat_group_invites(conversation_id, created_at desc);

alter table public.rs_chat_group_invites enable row level security;
revoke all on public.rs_chat_group_invites from public, anon, authenticated;
grant all on public.rs_chat_group_invites to service_role;

create or replace function public.signals_is_real_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(exists (
    select 1
    from auth.users u
    where u.id = p_user_id
      and u.email is not null
      and coalesce(u.is_anonymous, false) = false
      and u.email_confirmed_at is not null
  ), false);
$function$;

revoke all on function public.signals_is_real_user(uuid) from public, anon, authenticated;

-- Direct guest chats keep working. Group access requires a real account.
create or replace function public.signals_is_active_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(exists (
    select 1
    from public.rs_chat_conversation_members m
    join public.rs_chat_conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation_id
      and m.user_id = p_user_id
      and p_user_id = auth.uid()
      and m.left_at is null
      and (c.conversation_type <> 'group' or public.signals_is_real_user(p_user_id))
  ), false);
$function$;

revoke all on function public.signals_is_active_member(uuid, uuid) from public, anon;
grant execute on function public.signals_is_active_member(uuid, uuid) to authenticated;

create or replace function public.signals_create_group(
  p_name text,
  p_member_ids uuid[],
  p_category text default 'altro',
  p_description text default ''
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_name text := trim(coalesce(p_name, ''));
  v_category text := lower(trim(coalesce(p_category, 'altro')));
  v_description text := left(trim(coalesce(p_description, '')), 280);
  v_members uuid[];
  v_first uuid;
  v_conversation uuid;
begin
  if v_uid is null or not public.signals_is_real_user(v_uid) then
    raise exception 'real account required';
  end if;
  if v_name = '' or length(v_name) > 80 then
    raise exception 'group name must be 1-80 characters';
  end if;
  if v_category not in ('scuola','sport','lavoro','ufficio','famiglia','amici','community','altro') then
    v_category := 'altro';
  end if;
  if p_member_ids is null then raise exception 'members required'; end if;
  select array_agg(distinct x order by x) into v_members
  from unnest(p_member_ids) x
  where x is not null and x <> v_uid;
  if v_members is null or cardinality(v_members) < 1 then
    raise exception 'group must include at least one other member';
  end if;
  if exists (
    select 1 from unnest(v_members) x
    where not public.signals_is_real_user(x)
  ) then
    raise exception 'real members required';
  end if;
  v_first := v_members[1];
  insert into public.rs_chat_conversations(
    created_by, participant_one, participant_two, conversation_type,
    group_name, group_category, group_description, group_created_at
  ) values (
    v_uid, v_uid, v_first, 'group',
    v_name, v_category, v_description, now()
  ) returning id into v_conversation;
  insert into public.rs_chat_conversation_members(conversation_id, user_id, member_role)
  values (v_conversation, v_uid, 'owner');
  insert into public.rs_chat_conversation_members(conversation_id, user_id, member_role)
  select v_conversation, x, 'member' from unnest(v_members) x
  on conflict (conversation_id, user_id) do nothing;
  return v_conversation;
end;
$function$;

revoke all on function public.signals_create_group(text, uuid[], text, text) from public, anon;
grant execute on function public.signals_create_group(text, uuid[], text, text) to authenticated;

-- Keep the previous two-argument RPC working for older clients.
create or replace function public.signals_create_group(p_name text, p_member_ids uuid[])
returns uuid
language sql
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select public.signals_create_group(p_name, p_member_ids, 'altro', '');
$function$;

revoke all on function public.signals_create_group(text, uuid[]) from public, anon;
grant execute on function public.signals_create_group(text, uuid[]) to authenticated;

create or replace function public.signals_group_add_members(p_conversation_id uuid, p_member_ids uuid[])
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_members uuid[];
  v_added integer := 0;
begin
  if v_uid is null or not public.signals_is_real_user(v_uid) then
    raise exception 'real account required';
  end if;
  if not exists (
    select 1 from public.rs_chat_conversations c
    where c.id = p_conversation_id and c.conversation_type = 'group'
  ) then raise exception 'not a group'; end if;
  select member_role into v_role
  from public.rs_chat_conversation_members
  where conversation_id = p_conversation_id and user_id = v_uid and left_at is null;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'admin role required';
  end if;
  select array_agg(distinct x order by x) into v_members
  from unnest(coalesce(p_member_ids, '{}'::uuid[])) x
  where x is not null and x <> v_uid;
  if v_members is null or cardinality(v_members) = 0 then
    raise exception 'members required';
  end if;
  if exists (
    select 1 from unnest(v_members) x
    where not public.signals_is_real_user(x)
  ) then raise exception 'real members required'; end if;
  insert into public.rs_chat_conversation_members(conversation_id, user_id, member_role)
  select p_conversation_id, x, 'member' from unnest(v_members) x
  where not exists (
    select 1 from public.rs_chat_conversation_members m
    where m.conversation_id = p_conversation_id and m.user_id = x and m.left_at is null
  )
  on conflict (conversation_id, user_id) do update
    set left_at = null, member_role = 'member'
    where rs_chat_conversation_members.left_at is not null;
  get diagnostics v_added = row_count;
  return v_added;
end;
$function$;

revoke all on function public.signals_group_add_members(uuid, uuid[]) from public, anon;
grant execute on function public.signals_group_add_members(uuid, uuid[]) to authenticated;

create or replace function public.signals_group_create_invite(
  p_conversation_id uuid,
  p_max_uses integer default 20,
  p_valid_days integer default 7
)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_token text;
begin
  if v_uid is null or not public.signals_is_real_user(v_uid) then
    raise exception 'real account required';
  end if;
  select member_role into v_role
  from public.rs_chat_conversation_members m
  join public.rs_chat_conversations c on c.id = m.conversation_id
  where m.conversation_id = p_conversation_id
    and m.user_id = v_uid
    and m.left_at is null
    and c.conversation_type = 'group';
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'admin role required';
  end if;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.rs_chat_group_invites(
    conversation_id, token_hash, created_by, max_uses, expires_at
  ) values (
    p_conversation_id,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    v_uid,
    greatest(1, least(coalesce(p_max_uses, 20), 100)),
    now() + make_interval(days => greatest(1, least(coalesce(p_valid_days, 7), 30)))
  );
  return v_token;
end;
$function$;

revoke all on function public.signals_group_create_invite(uuid, integer, integer) from public, anon;
grant execute on function public.signals_group_create_invite(uuid, integer, integer) to authenticated;

create or replace function public.signals_group_join_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_invite public.rs_chat_group_invites%rowtype;
  v_already_active boolean;
begin
  if v_uid is null or not public.signals_is_real_user(v_uid) then
    raise exception 'real account required';
  end if;
  if p_token is null or length(trim(p_token)) < 32 then
    raise exception 'invalid invite';
  end if;
  select * into v_invite
  from public.rs_chat_group_invites
  where token_hash = encode(extensions.digest(trim(p_token), 'sha256'), 'hex')
  for update;
  if not found or v_invite.revoked_at is not null or v_invite.expires_at <= now() then
    raise exception 'invite expired or revoked';
  end if;
  select exists (
    select 1 from public.rs_chat_conversation_members
    where conversation_id = v_invite.conversation_id
      and user_id = v_uid
      and left_at is null
  ) into v_already_active;
  if v_already_active then return v_invite.conversation_id; end if;
  if v_invite.uses >= v_invite.max_uses then
    raise exception 'invite exhausted';
  end if;
  insert into public.rs_chat_conversation_members(conversation_id, user_id, member_role)
  values (v_invite.conversation_id, v_uid, 'member')
  on conflict (conversation_id, user_id) do update
    set left_at = null, member_role = 'member';
  update public.rs_chat_group_invites
  set uses = uses + 1
  where id = v_invite.id;
  return v_invite.conversation_id;
end;
$function$;

revoke all on function public.signals_group_join_invite(text) from public, anon;
grant execute on function public.signals_group_join_invite(text) to authenticated;

create or replace function public.signals_group_revoke_invites(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_revoked integer := 0;
begin
  if v_uid is null or not public.signals_is_real_user(v_uid) then
    raise exception 'real account required';
  end if;
  select member_role into v_role
  from public.rs_chat_conversation_members
  where conversation_id = p_conversation_id and user_id = v_uid and left_at is null;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'admin role required';
  end if;
  update public.rs_chat_group_invites
  set revoked_at = now()
  where conversation_id = p_conversation_id and revoked_at is null;
  get diagnostics v_revoked = row_count;
  return v_revoked;
end;
$function$;

revoke all on function public.signals_group_revoke_invites(uuid) from public, anon;
grant execute on function public.signals_group_revoke_invites(uuid) to authenticated;

create or replace function public.signals_group_remove_member(p_conversation_id uuid, p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_target_role text;
begin
  if v_uid is null or not public.signals_is_real_user(v_uid) then raise exception 'real account required'; end if;
  select member_role into v_role from public.rs_chat_conversation_members
  where conversation_id = p_conversation_id and user_id = v_uid and left_at is null;
  if v_role is null or v_role not in ('owner', 'admin') then raise exception 'permission denied'; end if;
  select member_role into v_target_role from public.rs_chat_conversation_members
  where conversation_id = p_conversation_id and user_id = p_member_id and left_at is null;
  if v_target_role is null then raise exception 'target is not an active member'; end if;
  if v_target_role = 'owner' then raise exception 'owner cannot be removed'; end if;
  if v_role = 'admin' and v_target_role = 'admin' then raise exception 'only owner can remove admins'; end if;
  update public.rs_chat_conversation_members
  set left_at = now()
  where conversation_id = p_conversation_id and user_id = p_member_id and left_at is null;
  return found;
end;
$function$;

revoke all on function public.signals_group_remove_member(uuid, uuid) from public, anon;
grant execute on function public.signals_group_remove_member(uuid, uuid) to authenticated;

create or replace function public.signals_group_set_role(p_conversation_id uuid, p_member_id uuid, p_role text)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.signals_is_real_user(v_uid) then raise exception 'real account required'; end if;
  if p_role is null or p_role not in ('admin', 'member') then raise exception 'role must be admin or member'; end if;
  if not exists (
    select 1 from public.rs_chat_conversation_members m
    join public.rs_chat_conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation_id
      and m.user_id = v_uid
      and m.member_role = 'owner'
      and m.left_at is null
      and c.conversation_type = 'group'
  ) then raise exception 'owner only'; end if;
  update public.rs_chat_conversation_members
  set member_role = p_role
  where conversation_id = p_conversation_id
    and user_id = p_member_id
    and left_at is null
    and member_role <> 'owner';
  return found;
end;
$function$;

revoke all on function public.signals_group_set_role(uuid, uuid, text) from public, anon;
grant execute on function public.signals_group_set_role(uuid, uuid, text) to authenticated;
