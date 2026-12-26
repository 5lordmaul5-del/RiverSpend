-- Harden ScrollChat notification trigger functions.
-- They are invoked only by table triggers; clients must not execute them directly.
-- Keep the trusted lookup path explicit and remove default PUBLIC function execution.
alter function public.rs_scrollchat_notify_follow()
  set search_path = pg_catalog, public;
alter function public.rs_scrollchat_notify_like()
  set search_path = pg_catalog, public;
alter function public.rs_scrollchat_notify_comment()
  set search_path = pg_catalog, public;

revoke all on function public.rs_scrollchat_notify_follow() from public, anon, authenticated;
revoke all on function public.rs_scrollchat_notify_like() from public, anon, authenticated;
revoke all on function public.rs_scrollchat_notify_comment() from public, anon, authenticated;

comment on function public.rs_scrollchat_notify_follow() is
  'Internal trigger only. Execution is revoked from client roles.';
comment on function public.rs_scrollchat_notify_like() is
  'Internal trigger only. Execution is revoked from client roles.';
comment on function public.rs_scrollchat_notify_comment() is
  'Internal trigger only. Execution is revoked from client roles.';
