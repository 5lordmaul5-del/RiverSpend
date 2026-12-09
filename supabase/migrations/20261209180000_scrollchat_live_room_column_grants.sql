-- Limit direct client updates on ScrollChat Live room metadata.
-- The host can only change lifecycle columns; descriptive fields remain immutable
-- through the public client API. The trusted server API uses its service role.
revoke update on table public.rs_scrollchat_live_rooms from authenticated;
grant update (status, closed_at) on table public.rs_scrollchat_live_rooms to authenticated;
