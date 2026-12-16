-- ScrollChat: allow secure external media links alongside uploaded Storage media.
-- Existing uploaded posts remain unchanged; this migration does not touch Storage objects.
alter table public.rs_scrollchat_posts
  alter column media_path drop not null,
  add column if not exists media_url text;

alter table public.rs_scrollchat_posts
  drop constraint if exists rs_scrollchat_posts_media_type_check;

alter table public.rs_scrollchat_posts
  add constraint rs_scrollchat_posts_media_type_check
    check (media_type in ('image','video','link')),
  add constraint rs_scrollchat_posts_media_source_check
    check (
      (media_path is not null and media_url is null)
      or (media_path is null and media_url is not null)
    ),
  add constraint rs_scrollchat_posts_media_url_https_check
    check (
      media_url is null
      or (
        char_length(media_url) between 9 and 2048
        and media_url ~ '^https://'
      )
    );

create index if not exists rs_scrollchat_posts_external_media_idx
  on public.rs_scrollchat_posts (created_at desc)
  where media_url is not null;
