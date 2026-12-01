-- Harden group-management RPC authorization and idempotent member additions.
-- This is a follow-up to the original member-management migration.
CREATE OR REPLACE FUNCTION public.signals_group_add_members(p_conversation_id uuid,p_member_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid:=auth.uid(); v_role text; v_members uuid[]; v_added integer:=0;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.rs_chat_conversations c WHERE c.id=p_conversation_id AND c.conversation_type='group') THEN RAISE EXCEPTION 'not a group'; END IF;
 SELECT member_role INTO v_role FROM public.rs_chat_conversation_members WHERE conversation_id=p_conversation_id AND user_id=v_uid AND left_at IS NULL;
 IF v_role IS NULL OR v_role NOT IN ('owner','admin') THEN RAISE EXCEPTION 'admin role required'; END IF;
 SELECT array_agg(DISTINCT x ORDER BY x) INTO v_members FROM unnest(coalesce(p_member_ids,'{}'::uuid[])) x WHERE x IS NOT NULL AND x<>v_uid;
 IF v_members IS NULL OR cardinality(v_members)=0 THEN RAISE EXCEPTION 'members required'; END IF;
 INSERT INTO public.rs_chat_conversation_members(conversation_id,user_id,member_role)
 SELECT p_conversation_id,x,'member' FROM unnest(v_members) x
 WHERE NOT EXISTS(SELECT 1 FROM public.rs_chat_conversation_members m WHERE m.conversation_id=p_conversation_id AND m.user_id=x AND m.left_at IS NULL)
 ON CONFLICT(conversation_id,user_id) DO UPDATE SET left_at=NULL,member_role='member' WHERE rs_chat_conversation_members.left_at IS NOT NULL;
 GET DIAGNOSTICS v_added=ROW_COUNT; RETURN v_added;
END; $$;

CREATE OR REPLACE FUNCTION public.signals_group_remove_member(p_conversation_id uuid,p_member_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid:=auth.uid(); v_role text; v_target_role text;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.rs_chat_conversations c WHERE c.id=p_conversation_id AND c.conversation_type='group') THEN RAISE EXCEPTION 'not a group'; END IF;
 SELECT member_role INTO v_role FROM public.rs_chat_conversation_members WHERE conversation_id=p_conversation_id AND user_id=v_uid AND left_at IS NULL;
 IF v_role IS NULL OR v_role NOT IN ('owner','admin') THEN RAISE EXCEPTION 'permission denied'; END IF;
 SELECT member_role INTO v_target_role FROM public.rs_chat_conversation_members WHERE conversation_id=p_conversation_id AND user_id=p_member_id AND left_at IS NULL;
 IF v_target_role IS NULL THEN RAISE EXCEPTION 'target is not an active member'; END IF;
 IF v_target_role='owner' THEN RAISE EXCEPTION 'owner cannot be removed'; END IF;
 IF v_role='admin' AND v_target_role='admin' THEN RAISE EXCEPTION 'only owner can remove admins'; END IF;
 UPDATE public.rs_chat_conversation_members SET left_at=now() WHERE conversation_id=p_conversation_id AND user_id=p_member_id AND left_at IS NULL;
 RETURN FOUND;
END; $$;

CREATE OR REPLACE FUNCTION public.signals_group_set_role(p_conversation_id uuid,p_member_id uuid,p_role text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid:=auth.uid();
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF p_role IS NULL OR p_role NOT IN ('admin','member') THEN RAISE EXCEPTION 'role must be admin or member'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.rs_chat_conversations c WHERE c.id=p_conversation_id AND c.conversation_type='group') THEN RAISE EXCEPTION 'not a group'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.rs_chat_conversation_members m WHERE m.conversation_id=p_conversation_id AND m.user_id=v_uid AND m.member_role='owner' AND m.left_at IS NULL) THEN RAISE EXCEPTION 'owner only'; END IF;
 UPDATE public.rs_chat_conversation_members SET member_role=p_role WHERE conversation_id=p_conversation_id AND user_id=p_member_id AND left_at IS NULL AND member_role<>'owner';
 RETURN FOUND;
END; $$;

CREATE OR REPLACE FUNCTION public.signals_group_leave(p_conversation_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid:=auth.uid(); v_role text;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.rs_chat_conversations c WHERE c.id=p_conversation_id AND c.conversation_type='group') THEN RAISE EXCEPTION 'not a group'; END IF;
 SELECT member_role INTO v_role FROM public.rs_chat_conversation_members WHERE conversation_id=p_conversation_id AND user_id=v_uid AND left_at IS NULL;
 IF v_role IS NULL THEN RAISE EXCEPTION 'not an active member'; END IF;
 IF v_role='owner' THEN RAISE EXCEPTION 'owner must transfer ownership before leaving'; END IF;
 UPDATE public.rs_chat_conversation_members SET left_at=now() WHERE conversation_id=p_conversation_id AND user_id=v_uid AND left_at IS NULL;
 RETURN FOUND;
END; $$;

REVOKE ALL ON FUNCTION public.signals_group_add_members(uuid,uuid[]) FROM public; GRANT EXECUTE ON FUNCTION public.signals_group_add_members(uuid,uuid[]) TO authenticated;
REVOKE ALL ON FUNCTION public.signals_group_remove_member(uuid,uuid) FROM public; GRANT EXECUTE ON FUNCTION public.signals_group_remove_member(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.signals_group_set_role(uuid,uuid,text) FROM public; GRANT EXECUTE ON FUNCTION public.signals_group_set_role(uuid,uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.signals_group_leave(uuid) FROM public; GRANT EXECUTE ON FUNCTION public.signals_group_leave(uuid) TO authenticated;
