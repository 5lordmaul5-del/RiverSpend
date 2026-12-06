-- SpaceSignals private tester allowlist enforced by SQL RLS.
-- The same database allowlist is checked by the login gate and every protected SQL policy.
create table if not exists public.rs_signals_testers (
  id uuid primary key default gen_random_uuid(),
  email text,
  phone text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  constraint rs_signals_testers_identity_check
    check (
      (nullif(btrim(email), '') is not null)::integer
      + (nullif(btrim(phone), '') is not null)::integer = 1
    ),
  constraint rs_signals_testers_email_normalized_check
    check (email is null or email = lower(btrim(email))),
  constraint rs_signals_testers_phone_e164_check
    check (phone is null or phone ~ '^\\+[1-9][0-9]{7,14}
create unique index if not exists rs_signals_testers_email_uidx
  on public.rs_signals_testers (lower(btrim(email)))
  where email is not null;
create unique index if not exists rs_signals_testers_phone_uidx
  on public.rs_signals_testers (regexp_replace(phone, '[[:space:]()-]', '', 'g'))
  where phone is not null;

alter table public.rs_signals_testers enable row level security;
revoke all on public.rs_signals_testers from anon, authenticated;
grant all on public.rs_signals_testers to service_role;

create or replace function public.signals_is_tester()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
  select coalesce(
    auth.uid() is not null
    and exists (
      select 1
      from auth.users u
      join public.rs_signals_testers t
        on t.enabled = true
       and (
         (t.email is not null and lower(btrim(t.email)) = lower(btrim(u.email)))
         or
         (t.phone is not null and regexp_replace(t.phone, '[[:space:]()-]', '', 'g')
           = regexp_replace(coalesce(u.phone, ''), '[[:space:]()-]', '', 'g'))
       )
      where u.id = auth.uid()
    ),
    false
  );
$function$;
revoke all on function public.signals_is_tester() from public, anon;
grant execute on function public.signals_is_tester() to authenticated;

-- Keep the login API and SQL policies on the same canonical allowlist.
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
    and (
      public.signals_is_tester()
      or exists (
        select 1
        from public.signals_lifetime_unlocks u
        where u.user_id = p_user_id
          and u.product_code = 'SIGNALS_LIFETIME'
          and u.status = 'active'
      )
    ),
    false
  );
$function$;
revoke all on function public.signals_has_lifetime_unlock(uuid) from public, anon;
grant execute on function public.signals_has_lifetime_unlock(uuid) to authenticated;

create or replace function public.signals_is_active_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(
    p_user_id is not null
    and p_user_id = auth.uid()
    and public.signals_is_tester()
    and exists (
      select 1
      from public.rs_chat_conversation_members m
      join public.rs_chat_conversations c on c.id = m.conversation_id
      where m.conversation_id = p_conversation_id
        and m.user_id = p_user_id
        and m.left_at is null
        and (
          c.conversation_type <> 'group'
          or public.signals_has_lifetime_unlock(p_user_id)
        )
    ),
    false
  );
$function$;

create or replace function public.signals_is_active_member_text(p_conversation_id_text text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(
    p_user_id is not null
    and p_user_id = auth.uid()
    and public.signals_is_tester()
    and exists (
      select 1
      from public.rs_chat_conversation_members m
      join public.rs_chat_conversations c on c.id = m.conversation_id
      where m.conversation_id::text = p_conversation_id_text
        and m.user_id = p_user_id
        and m.left_at is null
        and (
          c.conversation_type <> 'group'
          or public.signals_has_lifetime_unlock(p_user_id)
        )
    ),
    false
  );
$function$;
revoke all on function public.signals_is_active_member(uuid, uuid) from public, anon;
grant execute on function public.signals_is_active_member(uuid, uuid) to authenticated;
revoke all on function public.signals_is_active_member_text(text, uuid) from public, anon;
grant execute on function public.signals_is_active_member_text(text, uuid) to authenticated;

-- Profiles and avatar objects were previously visible to every authenticated account.
drop policy if exists "Signals appearance readable by authenticated members" on public.rs_signals_profile_appearance;
create policy "Signals appearance readable by authenticated members"
  on public.rs_signals_profile_appearance for select to authenticated
  using (public.signals_is_tester());
drop policy if exists "Signals users insert own appearance" on public.rs_signals_profile_appearance;
create policy "Signals users insert own appearance"
  on public.rs_signals_profile_appearance for insert to authenticated
  with check (user_id = auth.uid() and public.signals_is_tester());
drop policy if exists "Signals users update own appearance" on public.rs_signals_profile_appearance;
create policy "Signals users update own appearance"
  on public.rs_signals_profile_appearance for update to authenticated
  using (user_id = auth.uid() and public.signals_is_tester())
  with check (user_id = auth.uid() and public.signals_is_tester());

drop policy if exists "Signals avatar images readable by members" on storage.objects;
create policy "Signals avatar images readable by members"
  on storage.objects for select to authenticated
  using (bucket_id = 'signals-avatars' and public.signals_is_tester());
drop policy if exists "Signals users upload own avatar" on storage.objects;
create policy "Signals users upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  );
drop policy if exists "Signals users update own avatar" on storage.objects;
create policy "Signals users update own avatar"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  )
  with check (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  );
drop policy if exists "Signals users delete own avatar" on storage.objects;
create policy "Signals users delete own avatar"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  );
)
);
create unique index if not exists rs_signals_testers_email_uidx
  on public.rs_signals_testers (lower(btrim(email)))
  where email is not null;
create unique index if not exists rs_signals_testers_phone_uidx
  on public.rs_signals_testers (regexp_replace(phone, '[[:space:]()-]', '', 'g'))
  where phone is not null;

alter table public.rs_signals_testers enable row level security;
revoke all on public.rs_signals_testers from anon, authenticated;
grant all on public.rs_signals_testers to service_role;

create or replace function public.signals_is_tester()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
  select coalesce(
    auth.uid() is not null
    and exists (
      select 1
      from auth.users u
      join public.rs_signals_testers t
        on t.enabled = true
       and (
         (t.email is not null and lower(btrim(t.email)) = lower(btrim(u.email)))
         or
         (t.phone is not null and regexp_replace(t.phone, '[[:space:]()-]', '', 'g')
           = regexp_replace(coalesce(u.phone, ''), '[[:space:]()-]', '', 'g'))
       )
      where u.id = auth.uid()
    ),
    false
  );
$function$;
revoke all on function public.signals_is_tester() from public, anon;
grant execute on function public.signals_is_tester() to authenticated;

-- Keep the login API and SQL policies on the same canonical allowlist.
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
    and (
      public.signals_is_tester()
      or exists (
        select 1
        from public.signals_lifetime_unlocks u
        where u.user_id = p_user_id
          and u.product_code = 'SIGNALS_LIFETIME'
          and u.status = 'active'
      )
    ),
    false
  );
$function$;
revoke all on function public.signals_has_lifetime_unlock(uuid) from public, anon;
grant execute on function public.signals_has_lifetime_unlock(uuid) to authenticated;

create or replace function public.signals_is_active_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(
    p_user_id is not null
    and p_user_id = auth.uid()
    and public.signals_is_tester()
    and exists (
      select 1
      from public.rs_chat_conversation_members m
      join public.rs_chat_conversations c on c.id = m.conversation_id
      where m.conversation_id = p_conversation_id
        and m.user_id = p_user_id
        and m.left_at is null
        and (
          c.conversation_type <> 'group'
          or public.signals_has_lifetime_unlock(p_user_id)
        )
    ),
    false
  );
$function$;

create or replace function public.signals_is_active_member_text(p_conversation_id_text text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select coalesce(
    p_user_id is not null
    and p_user_id = auth.uid()
    and public.signals_is_tester()
    and exists (
      select 1
      from public.rs_chat_conversation_members m
      join public.rs_chat_conversations c on c.id = m.conversation_id
      where m.conversation_id::text = p_conversation_id_text
        and m.user_id = p_user_id
        and m.left_at is null
        and (
          c.conversation_type <> 'group'
          or public.signals_has_lifetime_unlock(p_user_id)
        )
    ),
    false
  );
$function$;
revoke all on function public.signals_is_active_member(uuid, uuid) from public, anon;
grant execute on function public.signals_is_active_member(uuid, uuid) to authenticated;
revoke all on function public.signals_is_active_member_text(text, uuid) from public, anon;
grant execute on function public.signals_is_active_member_text(text, uuid) to authenticated;

-- Profiles and avatar objects were previously visible to every authenticated account.
drop policy if exists "Signals appearance readable by authenticated members" on public.rs_signals_profile_appearance;
create policy "Signals appearance readable by authenticated members"
  on public.rs_signals_profile_appearance for select to authenticated
  using (public.signals_is_tester());
drop policy if exists "Signals users insert own appearance" on public.rs_signals_profile_appearance;
create policy "Signals users insert own appearance"
  on public.rs_signals_profile_appearance for insert to authenticated
  with check (user_id = auth.uid() and public.signals_is_tester());
drop policy if exists "Signals users update own appearance" on public.rs_signals_profile_appearance;
create policy "Signals users update own appearance"
  on public.rs_signals_profile_appearance for update to authenticated
  using (user_id = auth.uid() and public.signals_is_tester())
  with check (user_id = auth.uid() and public.signals_is_tester());

drop policy if exists "Signals avatar images readable by members" on storage.objects;
create policy "Signals avatar images readable by members"
  on storage.objects for select to authenticated
  using (bucket_id = 'signals-avatars' and public.signals_is_tester());
drop policy if exists "Signals users upload own avatar" on storage.objects;
create policy "Signals users upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  );
drop policy if exists "Signals users update own avatar" on storage.objects;
create policy "Signals users update own avatar"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  )
  with check (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  );
drop policy if exists "Signals users delete own avatar" on storage.objects;
create policy "Signals users delete own avatar"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'signals-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.signals_is_tester()
  );

create or replace function public.signals_group_leave(p_conversation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null or not public.signals_is_tester() then
    raise exception 'SpaceSignals tester access required';
  end if;
  if not exists (
    select 1 from public.rs_chat_conversations
    where id = p_conversation_id and conversation_type = 'group'
  ) then raise exception 'not a group'; end if;

  select member_role into v_role
  from public.rs_chat_conversation_members
  where conversation_id = p_conversation_id and user_id = v_uid and left_at is null;
  if v_role is null then raise exception 'not an active member'; end if;
  if v_role = 'owner' then raise exception 'owner must transfer ownership before leaving'; end if;

  update public.rs_chat_conversation_members
  set left_at = now()
  where conversation_id = p_conversation_id and user_id = v_uid and left_at is null;
  return found;
end;
$function$;
revoke all on function public.signals_group_leave(uuid) from public, anon;
grant execute on function public.signals_group_leave(uuid) to authenticated;

-- SECURITY DEFINER provisioning and call-signaling paths must enforce the same tester gate.
create or replace function public.signals_create_direct(p_peer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_one uuid;
  v_two uuid;
  v_id uuid;
begin
  if v_uid is null or not public.signals_is_tester() then
    raise exception 'SpaceSignals tester access required';
  end if;
  if p_peer_id is null or p_peer_id = v_uid then
    raise exception 'invalid participant';
  end if;
  if not exists(select 1 from auth.users where id = p_peer_id) then
    raise exception 'unknown member';
  end if;

  v_one := least(v_uid, p_peer_id);
  v_two := greatest(v_uid, p_peer_id);

  insert into public.rs_chat_conversations(created_by, participant_one, participant_two, conversation_type)
  values(v_uid, v_one, v_two, 'direct')
  on conflict (LEAST(participant_one,participant_two), GREATEST(participant_one,participant_two))
    where conversation_type = 'direct'
  do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.rs_chat_conversations
    where participant_one = v_one and participant_two = v_two and conversation_type = 'direct';
  end if;
  if v_id is null then raise exception 'direct conversation provisioning failed'; end if;

  insert into public.rs_chat_conversation_members(conversation_id, user_id, member_role)
  values
    (v_id, v_one, case when v_one = v_uid then 'owner' else 'member' end),
    (v_id, v_two, 'member')
  on conflict(conversation_id, user_id) do nothing;
  return v_id;
end;
$function$;
revoke all on function public.signals_create_direct(uuid) from public, anon;
grant execute on function public.signals_create_direct(uuid) to authenticated;

drop policy if exists signals_call_signals_receive on public.rs_chat_call_signals;
create policy signals_call_signals_receive
  on public.rs_chat_call_signals for select to authenticated
  using (
    recipient_id = auth.uid()
    and expires_at > now()
    and public.signals_is_tester()
    and public.signals_is_active_member(conversation_id, auth.uid())
  );
drop policy if exists signals_call_signals_send on public.rs_chat_call_signals;
create policy signals_call_signals_send
  on public.rs_chat_call_signals for insert to authenticated
  with check (
    sender_id = auth.uid()
    and recipient_id <> auth.uid()
    and expires_at > now()
    and expires_at <= now() + interval '10 minutes'
    and public.signals_is_tester()
    and public.signals_is_active_member(conversation_id, auth.uid())
    and public.signals_is_active_member(conversation_id, recipient_id)
    and exists (
      select 1 from public.rs_chat_conversations c
      where c.id = conversation_id and c.conversation_type = 'direct'
        and recipient_id in (c.participant_one, c.participant_two)
        and sender_id in (c.participant_one, c.participant_two)
    )
  );
drop policy if exists signals_call_signals_delete_received on public.rs_chat_call_signals;
create policy signals_call_signals_delete_received
  on public.rs_chat_call_signals for delete to authenticated
  using (
    public.signals_is_tester()
    and public.signals_is_active_member(conversation_id, auth.uid())
    and (recipient_id = auth.uid() or (sender_id = auth.uid() and expires_at < now()))
  );
