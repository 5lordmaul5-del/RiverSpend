-- Owner-only edit and recall for ScrollChat private messages.
ALTER TABLE public.rs_scrollchat_messages
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

DROP POLICY IF EXISTS "Users edit their own ScrollChat messages" ON public.rs_scrollchat_messages;
CREATE POLICY "Users edit their own ScrollChat messages"
  ON public.rs_scrollchat_messages FOR UPDATE TO authenticated
  USING (auth.uid() = sender_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = sender_id);

GRANT UPDATE (body, edited_at, deleted_at) ON public.rs_scrollchat_messages TO authenticated;
