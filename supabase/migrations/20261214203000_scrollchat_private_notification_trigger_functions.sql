-- ScrollChat notification helpers are trigger-only, not public RPC endpoints.
-- Trigger execution does not require granting API roles direct EXECUTE access.
revoke execute on function public.rs_scrollchat_notify_follow() from public, anon, authenticated;
revoke execute on function public.rs_scrollchat_notify_like() from public, anon, authenticated;
revoke execute on function public.rs_scrollchat_notify_comment() from public, anon, authenticated;
