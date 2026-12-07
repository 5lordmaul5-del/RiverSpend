-- Safe sender-owned edit and soft-delete lifecycle for the active Supabase Signals UI.
BEGIN;
ALTER TABLE public.rs_chat_messages
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION public.rs_guard_signals_message_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF current_setting('signals.message_lifecycle', true) = 'on'
     AND auth.uid() = OLD.sender_id THEN
    RETURN NEW;
  END IF;
  IF auth.uid() = OLD.sender_id THEN
    IF (to_jsonb(NEW) - ARRAY['attachment_path', 'metadata'])
       IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['attachment_path', 'metadata']) THEN
      RAISE EXCEPTION 'A sender may only finalize attachment metadata after sending a message';
    END IF;
  ELSE
    IF (to_jsonb(NEW) - 'read_at') IS DISTINCT FROM (to_jsonb(OLD) - 'read_at') THEN
      RAISE EXCEPTION 'A recipient may only update the read receipt of a message';
    END IF;
    IF OLD.read_at IS NOT NULL AND NEW.read_at IS DISTINCT FROM OLD.read_at THEN
      RAISE EXCEPTION 'A message read receipt cannot be cleared or rewritten';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.signals_edit_own_message(p_message_id uuid, p_body text)
RETURNS public.rs_chat_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid(); v_message public.rs_chat_messages;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  IF p_body IS NULL OR length(btrim(p_body)) = 0 OR length(p_body) > 100000 THEN
    RAISE EXCEPTION 'invalid message body';
  END IF;
  PERFORM set_config('signals.message_lifecycle', 'on', true);
  UPDATE public.rs_chat_messages m
     SET body = btrim(p_body), edited_at = now()
   WHERE m.id = p_message_id AND m.sender_id = v_uid
     AND m.deleted_at IS NULL AND m.message_type = 'text'
     AND coalesce(m.metadata->>'enigma', 'false') <> 'true'
     AND public.signals_is_active_member(m.conversation_id, v_uid)
  RETURNING m.* INTO v_message;
  IF NOT FOUND THEN RAISE EXCEPTION 'message not editable'; END IF;
  RETURN v_message;
END;
$$;

CREATE OR REPLACE FUNCTION public.signals_delete_own_message(p_message_id uuid)
RETURNS public.rs_chat_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid(); v_message public.rs_chat_messages;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  PERFORM set_config('signals.message_lifecycle', 'on', true);
  UPDATE public.rs_chat_messages m
     SET body = NULL, attachment_path = NULL, attachment_name = NULL,
         attachment_mime = NULL, attachment_size = NULL,
         metadata = '{}'::jsonb, deleted_at = now()
   WHERE m.id = p_message_id AND m.sender_id = v_uid
     AND m.deleted_at IS NULL
     AND public.signals_is_active_member(m.conversation_id, v_uid)
  RETURNING m.* INTO v_message;
  IF NOT FOUND THEN RAISE EXCEPTION 'message not deletable'; END IF;
  RETURN v_message;
END;
$$;

REVOKE ALL ON FUNCTION public.signals_edit_own_message(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.signals_delete_own_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.signals_edit_own_message(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.signals_delete_own_message(uuid) TO authenticated;
COMMIT;
