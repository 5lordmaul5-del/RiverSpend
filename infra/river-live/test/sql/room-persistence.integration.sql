\set ON_ERROR_STOP on
begin;
set role service_role;

do $$
declare
  v_room jsonb;
  v_room_id uuid;
  v_error text;
  v_recovery_room jsonb;
  v_recovery_room_id uuid;
  v_new_room jsonb;
begin
  v_room := public.riverlive_create_room(
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001'
  );
  v_room_id := (v_room->>'roomId')::uuid;
  if v_room->'participants'->0->>'role' <> 'owner' then
    raise exception 'creator was not assigned owner';
  end if;

  perform public.riverlive_join_room(v_room_id, '00000000-0000-4000-8000-000000000002', 32);
  if (public.riverlive_get_room(v_room_id)->'participants'->1->>'role') <> 'admin' then
    raise exception 'group admin was not mapped to room admin';
  end if;

  perform public.riverlive_join_room(v_room_id, '00000000-0000-4000-8000-000000000003', 32);
  perform public.riverlive_set_muted(
    v_room_id,
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000003',
    true
  );
  if (select muted from public.riverlive_room_participants
      where room_id=v_room_id and user_id='00000000-0000-4000-8000-000000000003') is not true then
    raise exception 'admin mute did not persist';
  end if;

  begin
    perform public.riverlive_set_muted(
      v_room_id,
      '00000000-0000-4000-8000-000000000003',
      '00000000-0000-4000-8000-000000000002',
      true
    );
    raise exception 'ordinary member unexpectedly moderated admin';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error = 'ordinary member unexpectedly moderated admin' then raise; end if;
    if v_error <> 'forbidden' then raise exception 'unexpected moderation error: %', v_error; end if;
  end;

  perform public.riverlive_leave_room(v_room_id, '00000000-0000-4000-8000-000000000003');
  if exists (select 1 from public.riverlive_room_participants
             where room_id=v_room_id and user_id='00000000-0000-4000-8000-000000000003' and left_at is null) then
    raise exception 'leave did not mark participant inactive';
  end if;

  perform public.riverlive_join_room(v_room_id, '00000000-0000-4000-8000-000000000003', 32);
  if not exists (select 1 from public.riverlive_room_participants
                 where room_id=v_room_id and user_id='00000000-0000-4000-8000-000000000003' and left_at is null) then
    raise exception 'rejoin did not reactivate participant';
  end if;

  begin
    perform public.riverlive_create_room(
      '10000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000004'
    );
    raise exception 'non-member unexpectedly created room';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error = 'non-member unexpectedly created room' then raise; end if;
    if v_error <> 'not_active_group_member' then raise exception 'unexpected membership error: %', v_error; end if;
  end;


  perform public.riverlive_leave_room(v_room_id, '00000000-0000-4000-8000-000000000001');
  if (public.riverlive_get_room(v_room_id)->>'status') <> 'closed' then
    raise exception 'owner departure did not close room';
  end if;

  -- Simulate an owner device disappearing. A live member's lookup prunes
  -- only the stale owner; the same owner can rejoin and retain ownership.
  v_recovery_room := public.riverlive_create_room(
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001'
  );
  v_recovery_room_id := (v_recovery_room->>'roomId')::uuid;
  perform public.riverlive_join_room(v_recovery_room_id, '00000000-0000-4000-8000-000000000003', 32);
  update public.riverlive_room_participants
    set last_seen_at = now() - interval '120 seconds'
    where room_id = v_recovery_room_id
      and user_id = '00000000-0000-4000-8000-000000000001';
  v_recovery_room := public.riverlive_find_active_room(
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000003',
    90
  );
  if v_recovery_room->>'roomId' <> v_recovery_room_id::text then
    raise exception 'room was not preserved while another participant remained';
  end if;
  if exists (select 1 from public.riverlive_room_participants
             where room_id = v_recovery_room_id
               and user_id = '00000000-0000-4000-8000-000000000001'
               and left_at is null) then
    raise exception 'stale owner was not marked inactive';
  end if;
  v_recovery_room := public.riverlive_join_room(
    v_recovery_room_id,
    '00000000-0000-4000-8000-000000000001',
    32
  );
  if not exists (select 1 from public.riverlive_room_participants
                 where room_id = v_recovery_room_id
                   and user_id = '00000000-0000-4000-8000-000000000001'
                   and member_role = 'owner' and left_at is null) then
    raise exception 'returning owner did not recover owner role';
  end if;

  -- Once every participant lease expires, lookup closes the room; the next
  -- create request must receive a different active room.
  update public.riverlive_room_participants
    set last_seen_at = now() - interval '120 seconds'
    where room_id = v_recovery_room_id and left_at is null;
  v_recovery_room := public.riverlive_find_active_room(
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000003',
    90
  );
  if v_recovery_room is not null then
    raise exception 'fully stale room was not closed';
  end if;
  if (select status from public.riverlive_rooms where id = v_recovery_room_id) <> 'closed' then
    raise exception 'empty room status was not closed';
  end if;
  v_new_room := public.riverlive_create_room(
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001'
  );
  if (v_new_room->>'roomId')::uuid = v_recovery_room_id then
    raise exception 'new meeting reused the closed room';
  end if;

  perform public.riverlive_leave_room(v_room_id, '00000000-0000-4000-8000-000000000001');
  if (public.riverlive_get_room(v_room_id)->>'status') <> 'closed' then
    raise exception 'owner departure did not close room';
  end if;
end $$;

rollback;
