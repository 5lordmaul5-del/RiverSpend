-- Permit active conversation members to read the roster for group administration.
-- The helper checks the caller's active membership; rows remain read-only to clients.
DROP POLICY IF EXISTS "Signals members can read conversation roster" ON public.rs_chat_conversation_members;
CREATE POLICY "Signals members can read conversation roster"
 ON public.rs_chat_conversation_members FOR SELECT TO authenticated
 USING (public.signals_is_active_member(conversation_id,auth.uid()));
