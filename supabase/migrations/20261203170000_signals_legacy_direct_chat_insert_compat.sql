-- Preserve legacy Signals clients while requiring the authenticated user to be a participant.
-- The table CHECK constraint rs_chat_creator_is_participant still requires created_by
-- to be one of the two participants; this policy does not permit third-party insertion.
drop policy if exists rs_chat_conversations_insert_participant on public.rs_chat_conversations;

create policy rs_chat_conversations_insert_participant
  on public.rs_chat_conversations
  for insert
  to authenticated
  with check (
    (select auth.uid()) in (participant_one, participant_two)
    and conversation_type = 'direct'
  );
