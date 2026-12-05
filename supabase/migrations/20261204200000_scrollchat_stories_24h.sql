-- ScrollChat 24-hour Stories. Expired rows are hidden by the application query.
create table if not exists public.rs_scrollchat_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_path text not null unique,
  constraint rs_scrollchat_stories_owner_path check (
    split_part(media_path, '/', 1) = user_id::text
    and split_part(media_path, '/', 2) = 'stories'
  ),
  media_type text not null check (media_type in ('image','video')),
  caption text not null default '' check (char_length(caption) <= 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create or replace function public.rs_scrollchat_set_story_expiry()
returns trigger language plpgsql as $$
begin
  new.created_at := now();
  new.expires_at := new.created_at + interval '24 hours';
  return new;
end;
$$;

drop trigger if exists rs_scrollchat_story_expiry on public.rs_scrollchat_stories;
create trigger rs_scrollchat_story_expiry
before insert on public.rs_scrollchat_stories
for each row execute function public.rs_scrollchat_set_story_expiry();

alter table public.rs_scrollchat_stories enable row level security;
drop policy if exists "ScrollChat active stories are readable" on public.rs_scrollchat_stories;
create policy "ScrollChat active stories are readable"
  on public.rs_scrollchat_stories for select to anon, authenticated
  using (expires_at > now());
drop policy if exists "ScrollChat users publish their own stories" on public.rs_scrollchat_stories;
create policy "ScrollChat users publish their own stories"
  on public.rs_scrollchat_stories for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "ScrollChat users delete their own stories" on public.rs_scrollchat_stories;
create policy "ScrollChat users delete their own stories"
  on public.rs_scrollchat_stories for delete to authenticated
  using (auth.uid() = user_id);

grant select on public.rs_scrollchat_stories to anon, authenticated;
grant insert, delete on public.rs_scrollchat_stories to authenticated;
create index if not exists rs_scrollchat_stories_expiry_idx
  on public.rs_scrollchat_stories (expires_at, created_at desc);
create index if not exists rs_scrollchat_stories_user_idx
  on public.rs_scrollchat_stories (user_id, created_at desc);

-- Stories use a separate PRIVATE bucket. Feed posts remain in the public
-- scrollchat-media bucket; a public bucket would expose expired story URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'scrollchat-stories', 'scrollchat-stories', false, 104857600,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ScrollChat story media is readable" on storage.objects;
drop policy if exists "ScrollChat users upload story media to own folder" on storage.objects;
drop policy if exists "ScrollChat users delete own story media" on storage.objects;
drop policy if exists "ScrollChat stories are readable by authenticated users" on storage.objects;
create policy "ScrollChat stories are readable by authenticated users"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'scrollchat-stories'
    and exists (
      select 1 from public.rs_scrollchat_stories s
      where s.media_path = name and s.expires_at > now()
    )
  );
drop policy if exists "ScrollChat users upload story media to own folder" on storage.objects;
create policy "ScrollChat users upload story media to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'scrollchat-stories'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] = 'stories'
  );
drop policy if exists "ScrollChat users delete own story media" on storage.objects;
create policy "ScrollChat users delete own story media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'scrollchat-stories'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] = 'stories'
  );
