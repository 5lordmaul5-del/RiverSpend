-- Membership-aware access control for Signals conversations and messages.
-- SECURITY DEFINER helper avoids RLS recursion; tightly scoped to membership lookup.
create or replace function public.signals_is_active_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
 select exists (
   select 1 from public.rs_chat_conversation_members m
   where m.conversation_id=p_conversation_id and m.user_id=p_user_id and m.left_at is null
 );
$$;
revoke all on function public.signals_is_active_member(uuid,uuid) from public;
grant execute on function public.signals_is_active_member(uuid,uuid) to authenticated;

drop policy if exists rs_chat_conversations_select_participant on public.rs_chat_conversations;
create policy rs_chat_conversations_select_participant
 on public.rs_chat_conversations for select to authenticated
 using (public.signals_is_active_member(id,auth.uid()));

drop policy if exists rs_chat_messages_select_participant on public.rs_chat_messages;
create policy rs_chat_messages_select_participant
 on public.rs_chat_messages for select to authenticated
 using (public.signals_is_active_member(conversation_id,auth.uid()));

drop policy if exists rs_chat_messages_insert_sender on public.rs_chat_messages;
create policy rs_chat_messages_insert_sender
 on public.rs_chat_messages for insert to authenticated
 with check (sender_id=auth.uid() and public.signals_is_active_member(conversation_id,auth.uid()));

drop policy if exists rs_chat_messages_update_recipient_read on public.rs_chat_messages;
create policy rs_chat_messages_update_recipient_read
 on public.rs_chat_messages for update to authenticated
 using (public.signals_is_active_member(conversation_id,auth.uid()) and sender_id<>auth.uid())
 with check (public.signals_is_active_member(conversation_id,auth.uid()) and sender_id<>auth.uid());

drop policy if exists rs_chat_messages_update_sender_upload on public.rs_chat_messages;
create policy rs_chat_messages_update_sender_upload
 on public.rs_chat_messages for update to authenticated
 using (sender_id=auth.uid() and public.signals_is_active_member(conversation_id,auth.uid()))
 with check (sender_id=auth.uid() and public.signals_is_active_member(conversation_id,auth.uid()));
