-- RiverSpaceSignals: free core messaging + one-time worldwide lifetime unlock.
-- Only verified server-side provider captures can activate a lifetime unlock.

create table if not exists public.signals_lifetime_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_code text not null default 'SIGNALS_LIFETIME',
  price_cents integer not null default 200 check (price_cents = 200),
  currency text not null default 'EUR' check (currency = 'EUR'),
  status text not null default 'pending'
    check (status in ('pending','active','failed','refunded','revoked')),
  provider text not null default 'paypal',
  provider_order_id text,
  provider_capture_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  updated_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  constraint signals_lifetime_unlocks_product_check
    check (product_code = 'SIGNALS_LIFETIME')
);

create unique index if not exists signals_lifetime_unlocks_one_active_per_user
  on public.signals_lifetime_unlocks(user_id, product_code)
  where status = 'active';
create unique index if not exists signals_lifetime_unlocks_one_pending_per_user
  on public.signals_lifetime_unlocks(user_id, product_code)
  where status = 'pending';
create unique index if not exists signals_lifetime_unlocks_provider_order_uidx
  on public.signals_lifetime_unlocks(provider, provider_order_id)
  where provider_order_id is not null;
create unique index if not exists signals_lifetime_unlocks_provider_capture_uidx
  on public.signals_lifetime_unlocks(provider, provider_capture_id)
  where provider_capture_id is not null;

alter table public.signals_lifetime_unlocks enable row level security;
revoke all on public.signals_lifetime_unlocks from anon, authenticated;
grant select on public.signals_lifetime_unlocks to authenticated;
drop policy if exists signals_lifetime_unlocks_read_own_active on public.signals_lifetime_unlocks;
create policy signals_lifetime_unlocks_read_own_active
  on public.signals_lifetime_unlocks
  for select to authenticated
  using (user_id = auth.uid() and status = 'active');

create or replace function public.signals_has_lifetime_unlock(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(
    p_user_id is not null
    and p_user_id = auth.uid()
    and exists (
      select 1
      from public.signals_lifetime_unlocks u
      where u.user_id = p_user_id
        and u.product_code = 'SIGNALS_LIFETIME'
        and u.status = 'active'
    ),
    false
  );
$function$;
revoke all on function public.signals_has_lifetime_unlock(uuid) from public, anon;
grant execute on function public.signals_has_lifetime_unlock(uuid) to authenticated;

-- Free accounts may access only direct conversations. Group access is a paid feature.
create or replace function public.signals_is_active_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.rs_chat_conversation_members m
    join public.rs_chat_conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation_id
      and m.user_id = p_user_id
      and p_user_id = auth.uid()
      and m.left_at is null
      and (
        c.conversation_type <> 'group'
        or public.signals_has_lifetime_unlock(p_user_id)
      )
  );
$function$;

create or replace function public.signals_is_active_member_text(p_conversation_id_text text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.rs_chat_conversation_members m
    join public.rs_chat_conversations c on c.id = m.conversation_id
    where m.conversation_id::text = p_conversation_id_text
      and m.user_id = p_user_id
      and p_user_id = auth.uid()
      and m.left_at is null
      and (
        c.conversation_type <> 'group'
        or public.signals_has_lifetime_unlock(p_user_id)
      )
  );
$function$;

revoke all on function public.signals_is_active_member(uuid, uuid) from public, anon;
grant execute on function public.signals_is_active_member(uuid, uuid) to authenticated;
revoke all on function public.signals_is_active_member_text(text, uuid) from public, anon;
grant execute on function public.signals_is_active_member_text(text, uuid) to authenticated;

-- A one-time unlock is required to create and administer group conversations.
create or replace function public.signals_create_group(p_name text, p_member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_name text := trim(coalesce(p_name,''));
  v_members uuid[];
  v_first uuid;
  v_conversation uuid;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  if not public.signals_has_lifetime_unlock(v_uid) then raise exception 'SIGNALS_LIFETIME_UNLOCK_REQUIRED'; end if;
  if v_name = '' or length(v_name) > 80 then raise exception 'group name must be 1-80 characters'; end if;
  if p_member_ids is null then raise exception 'members required'; end if;
  select array_agg(distinct x order by x) into v_members
  from unnest(p_member_ids) x where x is not null and x <> v_uid;
  if v_members is null or cardinality(v_members) < 1 then raise exception 'group must include at least one other member'; end if;
  if exists(select 1 from unnest(v_members) x where not exists(select 1 from auth.users u where u.id=x)) then
    raise exception 'unknown member';
  end if;
  v_first := v_members[1];
  insert into public.rs_chat_conversations(created_by,participant_one,participant_two,conversation_type,group_name,group_created_at)
  values(v_uid,v_uid,v_first,'group',v_name,now()) returning id into v_conversation;
  insert into public.rs_chat_conversation_members(conversation_id,user_id,member_role)
  values(v_conversation,v_uid,'owner');
  insert into public.rs_chat_conversation_members(conversation_id,user_id,member_role)
  select v_conversation,x,'member' from unnest(v_members) x
  on conflict(conversation_id,user_id) do nothing;
  return v_conversation;
end;
$function$;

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
  if v_uid is null then raise exception 'authentication required'; end if;
  if not public.signals_has_lifetime_unlock(v_uid) then raise exception 'SIGNALS_LIFETIME_UNLOCK_REQUIRED'; end if;
  if not exists(select 1 from public.rs_chat_conversations c where c.id=p_conversation_id and c.conversation_type='group') then raise exception 'not a group'; end if;
  select member_role into v_role from public.rs_chat_conversation_members
    where conversation_id=p_conversation_id and user_id=v_uid and left_at is null;
  if v_role is null or v_role not in ('owner','admin') then raise exception 'admin role required'; end if;
  select array_agg(distinct x order by x) into v_members
    from unnest(coalesce(p_member_ids,'{}'::uuid[])) x where x is not null and x<>v_uid;
  if v_members is null or cardinality(v_members)=0 then raise exception 'members required'; end if;
  if exists(select 1 from unnest(v_members) x where not exists(select 1 from auth.users u where u.id=x)) then raise exception 'unknown member'; end if;
  insert into public.rs_chat_conversation_members(conversation_id,user_id,member_role)
    select p_conversation_id,x,'member' from unnest(v_members) x
    where not exists(select 1 from public.rs_chat_conversation_members m where m.conversation_id=p_conversation_id and m.user_id=x and m.left_at is null)
    on conflict(conversation_id,user_id) do update set left_at=null,member_role='member'
    where rs_chat_conversation_members.left_at is not null;
  get diagnostics v_added = row_count;
  return v_added;
end;
$function$;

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
  if v_uid is null then raise exception 'authentication required'; end if;
  if not public.signals_has_lifetime_unlock(v_uid) then raise exception 'SIGNALS_LIFETIME_UNLOCK_REQUIRED'; end if;
  if not exists(select 1 from public.rs_chat_conversations c where c.id=p_conversation_id and c.conversation_type='group') then raise exception 'not a group'; end if;
  select member_role into v_role from public.rs_chat_conversation_members where conversation_id=p_conversation_id and user_id=v_uid and left_at is null;
  if v_role is null or v_role not in ('owner','admin') then raise exception 'permission denied'; end if;
  select member_role into v_target_role from public.rs_chat_conversation_members where conversation_id=p_conversation_id and user_id=p_member_id and left_at is null;
  if v_target_role is null then raise exception 'target is not an active member'; end if;
  if v_target_role='owner' then raise exception 'owner cannot be removed'; end if;
  if v_role='admin' and v_target_role='admin' then raise exception 'only owner can remove admins'; end if;
  update public.rs_chat_conversation_members set left_at=now() where conversation_id=p_conversation_id and user_id=p_member_id and left_at is null;
  return found;
end;
$function$;

create or replace function public.signals_group_set_role(p_conversation_id uuid, p_member_id uuid, p_role text)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  if not public.signals_has_lifetime_unlock(v_uid) then raise exception 'SIGNALS_LIFETIME_UNLOCK_REQUIRED'; end if;
  if p_role is null or p_role not in ('admin','member') then raise exception 'role must be admin or member'; end if;
  if not exists(select 1 from public.rs_chat_conversations c where c.id=p_conversation_id and c.conversation_type='group') then raise exception 'not a group'; end if;
  if not exists(select 1 from public.rs_chat_conversation_members m where m.conversation_id=p_conversation_id and m.user_id=v_uid and m.member_role='owner' and m.left_at is null) then
    raise exception 'owner only';
  end if;
  update public.rs_chat_conversation_members set member_role=p_role
    where conversation_id=p_conversation_id and user_id=p_member_id and left_at is null and member_role<>'owner';
  return found;
end;
$function$;

-- Existing permissive policies are replaced with a single entitlement-aware rule.
drop policy if exists rs_chat_conversations_select_participant on public.rs_chat_conversations;
create policy rs_chat_conversations_select_participant on public.rs_chat_conversations
  for select to authenticated using (public.signals_is_active_member(id, auth.uid()));

drop policy if exists "Signals members can read conversation roster" on public.rs_chat_conversation_members;
create policy "Signals members can read conversation roster" on public.rs_chat_conversation_members
  for select to authenticated using (public.signals_is_active_member(conversation_id, auth.uid()));
drop policy if exists "Signals members read own memberships" on public.rs_chat_conversation_members;
create policy "Signals members read own memberships" on public.rs_chat_conversation_members
  for select to authenticated using (auth.uid() = user_id and public.signals_is_active_member(conversation_id, auth.uid()));

drop policy if exists rs_chat_messages_select_participant on public.rs_chat_messages;
create policy rs_chat_messages_select_participant on public.rs_chat_messages
  for select to authenticated using (public.signals_is_active_member(conversation_id, auth.uid()));

drop policy if exists rs_chat_messages_insert_sender on public.rs_chat_messages;
create policy rs_chat_messages_insert_sender on public.rs_chat_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.signals_is_active_member(conversation_id, auth.uid())
    and (
      public.signals_has_lifetime_unlock(auth.uid())
      or (
        message_type in ('text','image','video')
        and coalesce(metadata->>'enigma','false') not in ('true','1')
        and coalesce(metadata->>'kind','') <> 'money_intent'
      )
    )
  );

drop policy if exists rs_chat_messages_update_sender_upload on public.rs_chat_messages;
create policy rs_chat_messages_update_sender_upload on public.rs_chat_messages
  for update to authenticated
  using (sender_id = auth.uid() and public.signals_is_active_member(conversation_id, auth.uid()))
  with check (
    sender_id = auth.uid()
    and public.signals_is_active_member(conversation_id, auth.uid())
    and (
      public.signals_has_lifetime_unlock(auth.uid())
      or (
        message_type in ('text','image','video')
        and coalesce(metadata->>'enigma','false') not in ('true','1')
        and coalesce(metadata->>'kind','') <> 'money_intent'
      )
    )
  );

-- Statuses, ENIGMA and device keys are premium features.
drop policy if exists "Signals statuses visible while active" on public.rs_chat_statuses;
create policy "Signals statuses visible while active" on public.rs_chat_statuses
  for select to authenticated using (expires_at > now() and public.signals_has_lifetime_unlock(auth.uid()));
drop policy if exists "Users create own Signals statuses" on public.rs_chat_statuses;
create policy "Users create own Signals statuses" on public.rs_chat_statuses
  for insert to authenticated with check (user_id = auth.uid() and public.signals_has_lifetime_unlock(auth.uid()));
drop policy if exists "Users delete own Signals statuses" on public.rs_chat_statuses;
create policy "Users delete own Signals statuses" on public.rs_chat_statuses
  for delete to authenticated using (user_id = auth.uid() and public.signals_has_lifetime_unlock(auth.uid()));
drop policy if exists "Users update own Signals statuses" on public.rs_chat_statuses;
create policy "Users update own Signals statuses" on public.rs_chat_statuses
  for update to authenticated using (user_id = auth.uid() and public.signals_has_lifetime_unlock(auth.uid()))
  with check (user_id = auth.uid() and public.signals_has_lifetime_unlock(auth.uid()));

drop policy if exists "Authenticated users can read Signals public device keys" on public.rs_chat_device_keys;
create policy "Authenticated users can read Signals public device keys" on public.rs_chat_device_keys
  for select to authenticated using (public.signals_has_lifetime_unlock(auth.uid()));
drop policy if exists "Users manage their own Signals device keys" on public.rs_chat_device_keys;
create policy "Users manage their own Signals device keys" on public.rs_chat_device_keys
  for insert to authenticated with check (auth.uid() = user_id and public.signals_has_lifetime_unlock(auth.uid()));
drop policy if exists "Users update their own Signals device keys" on public.rs_chat_device_keys;
create policy "Users update their own Signals device keys" on public.rs_chat_device_keys
  for update to authenticated using (auth.uid() = user_id and public.signals_has_lifetime_unlock(auth.uid()))
  with check (auth.uid() = user_id and public.signals_has_lifetime_unlock(auth.uid()));
drop policy if exists "Users delete their own Signals device keys" on public.rs_chat_device_keys;
create policy "Users delete their own Signals device keys" on public.rs_chat_device_keys
  for delete to authenticated using (auth.uid() = user_id and public.signals_has_lifetime_unlock(auth.uid()));

drop policy if exists "Conversation participants can read Enigma consent" on public.rs_chat_enigma_consents;
create policy "Conversation participants can read Enigma consent" on public.rs_chat_enigma_consents
  for select to authenticated using (
    public.signals_has_lifetime_unlock(auth.uid())
    and exists(select 1 from public.rs_chat_conversations c
      where c.id=rs_chat_enigma_consents.conversation_id
        and (auth.uid()=c.participant_one or auth.uid()=c.participant_two))
  );
drop policy if exists "Participants can set their own Enigma consent" on public.rs_chat_enigma_consents;
create policy "Participants can set their own Enigma consent" on public.rs_chat_enigma_consents
  for insert to authenticated with check (
    auth.uid()=user_id and public.signals_has_lifetime_unlock(auth.uid())
    and exists(select 1 from public.rs_chat_conversations c
      where c.id=rs_chat_enigma_consents.conversation_id
        and c.conversation_type='direct'
        and (auth.uid()=c.participant_one or auth.uid()=c.participant_two))
  );
drop policy if exists "Participants can change their own Enigma consent" on public.rs_chat_enigma_consents;
create policy "Participants can change their own Enigma consent" on public.rs_chat_enigma_consents
  for update to authenticated using (
    auth.uid()=user_id and public.signals_has_lifetime_unlock(auth.uid())
    and exists(select 1 from public.rs_chat_conversations c
      where c.id=rs_chat_enigma_consents.conversation_id
        and c.conversation_type='direct'
        and (auth.uid()=c.participant_one or auth.uid()=c.participant_two))
  ) with check (
    auth.uid()=user_id and public.signals_has_lifetime_unlock(auth.uid())
    and exists(select 1 from public.rs_chat_conversations c
      where c.id=rs_chat_enigma_consents.conversation_id
        and c.conversation_type='direct'
        and (auth.uid()=c.participant_one or auth.uid()=c.participant_two))
  );

-- Private media: the free plan may upload/read only direct-chat photos and videos.
drop policy if exists "Signals members can upload conversation media" on storage.objects;
create policy "Signals members can upload conversation media" on storage.objects
  for insert to authenticated with check (
    bucket_id='signals-private-media'
    and public.signals_is_active_member_text((storage.foldername(name))[1], auth.uid())
    and (storage.foldername(name))[2]=auth.uid()::text
    and (
      public.signals_has_lifetime_unlock(auth.uid())
      or (lower(coalesce(metadata->>'mimetype','')) like 'image/%' and coalesce((metadata->>'size')::bigint,0) <= 10485760)
      or (lower(coalesce(metadata->>'mimetype','')) like 'video/%' and coalesce((metadata->>'size')::bigint,0) <= 52428800)
    )
  );
drop policy if exists "Signals members can read conversation media" on storage.objects;
create policy "Signals members can read conversation media" on storage.objects
  for select to authenticated using (
    bucket_id='signals-private-media'
    and public.signals_is_active_member_text((storage.foldername(name))[1], auth.uid())
    and (
      public.signals_has_lifetime_unlock(auth.uid())
      or (lower(coalesce(metadata->>'mimetype','')) like 'image/%' and coalesce((metadata->>'size')::bigint,0) <= 10485760)
      or (lower(coalesce(metadata->>'mimetype','')) like 'video/%' and coalesce((metadata->>'size')::bigint,0) <= 52428800)
    )
  );
drop policy if exists "Signals members can delete conversation media" on storage.objects;
create policy "Signals members can delete conversation media" on storage.objects
  for delete to authenticated using (
    bucket_id='signals-private-media'
    and public.signals_is_active_member_text((storage.foldername(name))[1], auth.uid())
    and (storage.foldername(name))[2]=auth.uid()::text
    and (
      public.signals_has_lifetime_unlock(auth.uid())
      or lower(coalesce(metadata->>'mimetype','')) like 'image/%'
      or lower(coalesce(metadata->>'mimetype','')) like 'video/%'
    )
  );

-- Status media is also part of the lifetime tier.
drop policy if exists "Signals status media read authenticated" on storage.objects;
create policy "Signals status media read authenticated" on storage.objects
  for select to authenticated using (bucket_id='signals-status-media' and public.signals_has_lifetime_unlock(auth.uid()));
drop policy if exists "Signals status media upload own" on storage.objects;
create policy "Signals status media upload own" on storage.objects
  for insert to authenticated with check (
    bucket_id='signals-status-media'
    and (storage.foldername(name))[1]=auth.uid()::text
    and public.signals_has_lifetime_unlock(auth.uid())
  );
drop policy if exists "Signals status media delete own" on storage.objects;
create policy "Signals status media delete own" on storage.objects
  for delete to authenticated using (
    bucket_id='signals-status-media'
    and (storage.foldername(name))[1]=auth.uid()::text
    and public.signals_has_lifetime_unlock(auth.uid())
  );

-- RiverPay revenue classification for the digital lifetime license.
insert into public.rs_revenue_sources(code,name,description,active)
values (
  'SIGNALS_LIFETIME_LICENSE',
  'RiverSpaceSignals — Licenza a vita',
  'Pagamento una tantum per lo sblocco mondiale delle funzioni avanzate RiverSpaceSignals.',
  true
)
on conflict (code) do update
set name=excluded.name, description=excluded.description, active=true;
