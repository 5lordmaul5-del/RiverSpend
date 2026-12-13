-- Keep SpaceSignals privileged RPCs unavailable to anonymous sessions.
-- Authenticated users retain EXECUTE; each function also validates auth.uid().
REVOKE EXECUTE ON FUNCTION public.signals_create_direct(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.signals_create_group(text, uuid[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.signals_group_add_members(uuid, uuid[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.signals_group_leave(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.signals_group_remove_member(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.signals_group_set_role(uuid, uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.signals_mark_messages_read(uuid, uuid[]) FROM anon;
