-- ScrollChat: allow RiverCloud video object keys while preserving owner scoping.
alter table public.rs_scrollchat_posts drop constraint if exists rs_scrollchat_media_owner_path;
alter table public.rs_scrollchat_posts add constraint rs_scrollchat_media_owner_path
check (media_path is null or media_path like user_id::text || '/%' or media_path like 'users/' || user_id::text || '/videos/%');
