-- RiverSpaceSignals profile portraits and beam preferences.
-- This migration is committed only; it is not applied to any live Supabase project.
create table if not exists public.rs_signals_profile_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  avatar_path text,
  beam_color text not null default '#36cfff'
    check (beam_color in ('#36cfff','#ff4b62','#a879ff','#43d17a','#f2bd4b','#35d6c8')),
  updated_at timestamptz not null default now()
);

alter table public.rs_signals_profile_settings enable row level security;

drop policy if exists "Signals profile settings readable by authenticated users" on public.rs_signals_profile_settings;
create policy "Signals profile settings readable by authenticated users"
  on public.rs_signals_profile_settings for select to authenticated using (true);

drop policy if exists "Users manage own Signals profile settings" on public.rs_signals_profile_settings;
create policy "Users manage own Signals profile settings"
  on public.rs_signals_profile_settings for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own Signals profile settings" on public.rs_signals_profile_settings;
create policy "Users update own Signals profile settings"
  on public.rs_signals_profile_settings for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signals-profile-avatars', 'signals-profile-avatars', false, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Signals avatar authenticated read" on storage.objects;
drop policy if exists "Signals avatar public read" on storage.objects;
create policy "Signals avatar authenticated read" on storage.objects
  for select to authenticated using (bucket_id = 'signals-profile-avatars');

drop policy if exists "Signals avatar owner upload" on storage.objects;
create policy "Signals avatar owner upload" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'signals-profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Signals avatar owner update" on storage.objects;
create policy "Signals avatar owner update" on storage.objects
  for update to authenticated using (
    bucket_id = 'signals-profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'signals-profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Signals avatar owner delete" on storage.objects;
create policy "Signals avatar owner delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'signals-profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text
  );
