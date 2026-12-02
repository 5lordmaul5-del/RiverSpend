-- Make direct-chat provisioning race-safe against concurrent requests from both participants.
-- The partial expression index introduced for direct conversations is the conflict arbiter.
CREATE OR REPLACE FUNCTION public.signals_create_direct(p_peer_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE
 v_uid uuid:=auth.uid();
 v_one uuid;
 v_two uuid;
 v_id uuid;
BEGIN
 IF v_uid IS NULL OR p_peer_id IS NULL OR p_peer_id=v_uid THEN
  RAISE EXCEPTION 'invalid participant';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_peer_id) THEN
  RAISE EXCEPTION 'unknown member';
 END IF;

 v_one:=least(v_uid,p_peer_id);
 v_two:=greatest(v_uid,p_peer_id);

 INSERT INTO public.rs_chat_conversations(created_by,participant_one,participant_two,conversation_type)
 VALUES(v_uid,v_one,v_two,'direct')
 ON CONFLICT (LEAST(participant_one,participant_two), GREATEST(participant_one,participant_two))
 WHERE conversation_type='direct'
 DO NOTHING
 RETURNING id INTO v_id;

 -- If another request won the unique-index race, fetch its committed row.
 IF v_id IS NULL THEN
  SELECT id INTO v_id
  FROM public.rs_chat_conversations
  WHERE LEAST(participant_one,participant_two)=v_one
    AND GREATEST(participant_one,participant_two)=v_two
    AND conversation_type='direct';
 END IF;
 IF v_id IS NULL THEN
  RAISE EXCEPTION 'direct conversation provisioning failed';
 END IF;

 INSERT INTO public.rs_chat_conversation_members(conversation_id,user_id,member_role)
 VALUES
  (v_id,v_one,CASE WHEN v_one=v_uid THEN 'owner' ELSE 'member' END),
  (v_id,v_two,'member')
 ON CONFLICT(conversation_id,user_id) DO NOTHING;
 RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.signals_create_direct(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.signals_create_direct(uuid) TO authenticated;
