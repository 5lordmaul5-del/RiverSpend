-- Expand Signals group provisioning without an artificial member cap.
-- Direct-chat uniqueness remains enforced only for direct conversations.
ALTER TABLE public.rs_chat_conversations DROP CONSTRAINT IF EXISTS rs_chat_pair_unique;
CREATE UNIQUE INDEX IF NOT EXISTS rs_chat_direct_pair_unique
 ON public.rs_chat_conversations (LEAST(participant_one,participant_two), GREATEST(participant_one,participant_two))
 WHERE conversation_type='direct';

CREATE OR REPLACE FUNCTION public.signals_create_group(p_name text, p_member_ids uuid[])
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_name text := trim(coalesce(p_name,'')); v_members uuid[]; v_first uuid; v_conversation uuid;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF v_name='' OR length(v_name)>80 THEN RAISE EXCEPTION 'group name must be 1-80 characters'; END IF;
 IF p_member_ids IS NULL THEN RAISE EXCEPTION 'members required'; END IF;
 SELECT array_agg(DISTINCT x ORDER BY x) INTO v_members FROM unnest(p_member_ids) x WHERE x IS NOT NULL AND x<>v_uid;
 IF v_members IS NULL OR cardinality(v_members)<1 THEN RAISE EXCEPTION 'group must include at least one other member'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(v_members) x WHERE NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=x)) THEN RAISE EXCEPTION 'unknown member'; END IF;
 v_first:=v_members[1];
 INSERT INTO public.rs_chat_conversations(created_by,participant_one,participant_two,conversation_type,group_name,group_created_at)
 VALUES(v_uid,v_uid,v_first,'group',v_name,now()) RETURNING id INTO v_conversation;
 INSERT INTO public.rs_chat_conversation_members(conversation_id,user_id,member_role) VALUES(v_conversation,v_uid,'owner');
 INSERT INTO public.rs_chat_conversation_members(conversation_id,user_id,member_role)
 SELECT v_conversation,x,'member' FROM unnest(v_members) x ON CONFLICT(conversation_id,user_id) DO NOTHING;
 RETURN v_conversation;
END; $$;
REVOKE ALL ON FUNCTION public.signals_create_group(text,uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.signals_create_group(text,uuid[]) TO authenticated;
