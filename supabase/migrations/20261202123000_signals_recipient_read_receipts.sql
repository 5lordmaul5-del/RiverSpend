-- Allow an authenticated conversation recipient to mark incoming messages as read.
-- The existing BEFORE UPDATE trigger rs_guard_signals_message_update() ensures
-- recipients can change read_at only; senders retain their attachment-finalization policy.

drop policy if exists "rs_chat_messages_update_recipient_read_receipt" on public.rs_chat_messages;

create policy "rs_chat_messages_update_recipient_read_receipt"
  on public.rs_chat_messages
  for update
  to authenticated
  using (
    sender_id <> auth.uid()
    and signals_is_active_member(conversation_id, auth.uid())
  )
  with check (
    sender_id <> auth.uid()
    and signals_is_active_member(conversation_id, auth.uid())
  );
