-- ScrollChat multi-photo posts. Existing media_path remains the first item for backwards compatibility.
alter table public.rs_scrollchat_posts
  add column if not exists media_paths text[] not null default '{}';

alter table public.rs_scrollchat_posts
  drop constraint if exists rs_scrollchat_posts_media_paths_limit;

alter table public.rs_scrollchat_posts
  add constraint rs_scrollchat_posts_media_paths_limit
  check (cardinality(media_paths) <= 20);

update public.rs_scrollchat_posts
set media_paths = array[media_path]
where cardinality(media_paths) = 0 and media_path is not null;
