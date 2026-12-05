-- ScrollChat: persistent public media feed.
-- Apply only after reviewing the target Supabase project's quota and storage policy.
create table if not exists public.rs_scrollchat_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_path text not null unique,
  constraint rs_scrollchat_media_owner_path check (split_part(media_path, '/', 1) = user_id::text),
  media_type text not null check (media_type in ('image','video')),
  caption text not null default '' check (char_length(caption) <= 500),
  created_at timestamptz not null default now()
);

alter table public.rs_scrollchat_posts enable row level security;

drop policy if exists "ScrollChat published feed is readable" on public.rs_scrollchat_posts;
create policy "ScrollChat published feed is readable"
  on public.rs_scrollchat_posts for select
  to anon, authenticated using (true);

drop policy if exists "ScrollChat users publish their own posts" on public.rs_scrollchat_posts;
create policy "ScrollChat users publish their own posts"
  on public.rs_scrollchat_posts for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "ScrollChat users delete their own posts" on public.rs_scrollchat_posts;
create policy "ScrollChat users delete their own posts"
  on public.rs_scrollchat_posts for delete
  to authenticated using (auth.uid() = user_id);

grant select on public.rs_scrollchat_posts to anon, authenticated;
grant insert, delete on public.rs_scrollchat_posts to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'scrollchat-media', 'scrollchat-media', true, 104857600,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ScrollChat media is publicly readable" on storage.objects;
create policy "ScrollChat media is publicly readable"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'scrollchat-media');

drop policy if exists "ScrollChat users upload to their own folder" on storage.objects;
create policy "ScrollChat users upload to their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'scrollchat-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "ScrollChat users delete their own media" on storage.objects;
create policy "ScrollChat users delete their own media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'scrollchat-media' and (storage.foldername(name))[1] = auth.uid()::text);

create index if not exists rs_scrollchat_posts_created_at_idx on public.rs_scrollchat_posts (created_at desc);
create index if not exists rs_scrollchat_posts_user_id_idx on public.rs_scrollchat_posts (user_id, created_at desc);
