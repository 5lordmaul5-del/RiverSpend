-- Safe owner-only edit and recall for SpaceSignals messages.
ALTER TABLE public.rs_chat_messages
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION public.signals_edit_own_message(p_message_id uuid, p_body text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  IF p_body IS NULL OR length(btrim(p_body)) = 0 OR length(p_body) > 4000 THEN
    RAISE EXCEPTION 'message text must contain 1 to 4000 characters';
  END IF;
  UPDATE public.rs_chat_messages m
     SET body = btrim(p_body), edited_at = now()
   WHERE m.id = p_message_id
     AND m.sender_id = v_uid
     AND m.message_type = 'text'
     AND m.deleted_at IS NULL
     AND coalesce(m.metadata->>'enigma','false') <> 'true'
     AND public.signals_is_active_member(m.conversation_id, v_uid);
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.signals_recall_own_message(p_message_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  UPDATE public.rs_chat_messages m
     SET body = 'Messaggio eliminato',
         deleted_at = now(),
         edited_at = NULL,
         metadata = coalesce(m.metadata, '{}'::jsonb) || jsonb_build_object('deleted', true)
   WHERE m.id = p_message_id
     AND m.sender_id = v_uid
     AND m.deleted_at IS NULL
     AND public.signals_is_active_member(m.conversation_id, v_uid);
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.signals_edit_own_message(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.signals_recall_own_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.signals_edit_own_message(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.signals_recall_own_message(uuid) TO authenticated;
