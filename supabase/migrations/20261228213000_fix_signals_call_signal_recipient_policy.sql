create or replace function public.signals_call_peer_is_active_member(p_conversation_id uuid, p_peer_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.rs_chat_conversations c
    join public.rs_chat_conversation_members me
      on me.conversation_id = c.id
     and me.user_id = auth.uid()
     and me.left_at is null
    join public.rs_chat_conversation_members peer
      on peer.conversation_id = c.id
     and peer.user_id = p_peer_id
     and peer.left_at is null
    where c.id = p_conversation_id
      and c.conversation_type = 'direct'
      and p_peer_id <> auth.uid()
  );
$function$;

revoke all on function public.signals_call_peer_is_active_member(uuid, uuid) from public;
revoke all on function public.signals_call_peer_is_active_member(uuid, uuid) from anon;
grant execute on function public.signals_call_peer_is_active_member(uuid, uuid) to authenticated;
grant execute on function public.signals_call_peer_is_active_member(uuid, uuid) to service_role;

drop policy if exists signals_call_signals_send on public.rs_chat_call_signals;
create policy signals_call_signals_send
on public.rs_chat_call_signals
for insert
to authenticated
with check (
  sender_id = auth.uid()
  and recipient_id <> auth.uid()
  and expires_at > now()
  and expires_at <= (now() + interval '10 minutes')
  and public.signals_is_active_member(conversation_id, auth.uid())
  and public.signals_call_peer_is_active_member(conversation_id, recipient_id)
  and exists (
    select 1
    from public.rs_chat_conversations c
    where c.id = rs_chat_call_signals.conversation_id
      and c.conversation_type = 'direct'
      and (rs_chat_call_signals.recipient_id = c.participant_one or rs_chat_call_signals.recipient_id = c.participant_two)
      and (rs_chat_call_signals.sender_id = c.participant_one or rs_chat_call_signals.sender_id = c.participant_two)
  )
);
