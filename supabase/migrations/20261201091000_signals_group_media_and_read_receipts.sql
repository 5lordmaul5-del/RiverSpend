-- Group-aware media access and per-member read receipts; no data is deleted.
CREATE TABLE IF NOT EXISTS public.rs_chat_message_reads (
 message_id uuid NOT NULL REFERENCES public.rs_chat_messages(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 read_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(message_id,user_id)
);
ALTER TABLE public.rs_chat_message_reads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signals members can read receipts in active conversations" ON public.rs_chat_message_reads;
CREATE POLICY "Signals members can read receipts in active conversations"
 ON public.rs_chat_message_reads FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.rs_chat_messages m WHERE m.id=message_id AND public.signals_is_active_member(m.conversation_id,auth.uid())));
GRANT SELECT ON public.rs_chat_message_reads TO authenticated;

-- Read receipts are updated through a validated SECURITY DEFINER function.
DROP POLICY IF EXISTS rs_chat_messages_update_recipient_read ON public.rs_chat_messages;
DROP POLICY IF EXISTS rs_chat_messages_delete_sender_failed_attachment ON public.rs_chat_messages;
CREATE POLICY rs_chat_messages_delete_sender_failed_attachment ON public.rs_chat_messages FOR DELETE TO authenticated USING (sender_id=auth.uid() AND public.signals_is_active_member(conversation_id,auth.uid()) AND metadata->>'upload_status'='failed' AND attachment_path IS NULL);
REVOKE UPDATE ON public.rs_chat_messages FROM public, anon, authenticated;
GRANT UPDATE (attachment_path,metadata) ON public.rs_chat_messages TO authenticated;
CREATE OR REPLACE FUNCTION public.signals_mark_messages_read(p_conversation_id uuid,p_message_ids uuid[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid:=auth.uid(); v_type text; v_changed integer:=0;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF NOT public.signals_is_active_member(p_conversation_id,v_uid) THEN RAISE EXCEPTION 'not an active conversation member'; END IF;
 SELECT conversation_type INTO v_type FROM public.rs_chat_conversations WHERE id=p_conversation_id;
 IF coalesce(p_message_ids,'{}'::uuid[]) IS NULL OR cardinality(coalesce(p_message_ids,'{}'::uuid[]))=0 THEN RETURN 0; END IF;
 IF v_type='group' THEN
  INSERT INTO public.rs_chat_message_reads(message_id,user_id,read_at)
  SELECT m.id,v_uid,now() FROM public.rs_chat_messages m
  WHERE m.conversation_id=p_conversation_id AND m.id=ANY(p_message_ids) AND m.sender_id<>v_uid
  ON CONFLICT(message_id,user_id) DO NOTHING;
  GET DIAGNOSTICS v_changed=ROW_COUNT;
 ELSE
  UPDATE public.rs_chat_messages m SET read_at=now()
  WHERE m.conversation_id=p_conversation_id AND m.id=ANY(p_message_ids) AND m.sender_id<>v_uid AND m.read_at IS NULL;
  GET DIAGNOSTICS v_changed=ROW_COUNT;
 END IF;
 RETURN v_changed;
END; $$;
REVOKE ALL ON FUNCTION public.signals_mark_messages_read(uuid,uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.signals_mark_messages_read(uuid,uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.signals_is_active_member_text(p_conversation_id_text text,p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $signals_member$
 SELECT EXISTS (SELECT 1 FROM public.rs_chat_conversation_members m
  WHERE m.conversation_id::text=p_conversation_id_text AND m.user_id=p_user_id AND m.left_at IS NULL);
$signals_member$;
REVOKE ALL ON FUNCTION public.signals_is_active_member_text(text,uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.signals_is_active_member_text(text,uuid) TO authenticated;

-- Storage paths are conversation-id prefixed. Authorization now follows active membership.
DROP POLICY IF EXISTS "Signals participants can read conversation media" ON storage.objects;
DROP POLICY IF EXISTS "Signals participants can upload conversation media" ON storage.objects;
DROP POLICY IF EXISTS "Signals participants can delete own conversation media" ON storage.objects;
CREATE POLICY "Signals members can read conversation media"
 ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id='signals-private-media' AND public.signals_is_active_member_text((storage.foldername(name))[1],auth.uid()) AND (storage.foldername(name))[2]=(auth.uid())::text);
CREATE POLICY "Signals members can upload conversation media"
 ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id='signals-private-media' AND public.signals_is_active_member_text((storage.foldername(name))[1],auth.uid()) AND (storage.foldername(name))[2]=(auth.uid())::text);
CREATE POLICY "Signals members can delete conversation media"
 ON storage.objects FOR DELETE TO authenticated
 USING (bucket_id='signals-private-media' AND public.signals_is_active_member((storage.foldername(name))[1]::uuid,auth.uid()));
