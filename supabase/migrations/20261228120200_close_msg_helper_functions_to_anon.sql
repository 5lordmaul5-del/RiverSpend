-- Applied in production 2026-12-28 via Supabase MCP (close_msg_helper_functions_to_anon).
revoke execute on function public.msg_is_creator(uuid) from public, anon;
revoke execute on function public.msg_is_member(uuid) from public, anon;
grant execute on function public.msg_is_creator(uuid) to authenticated;
grant execute on function public.msg_is_member(uuid) to authenticated;
