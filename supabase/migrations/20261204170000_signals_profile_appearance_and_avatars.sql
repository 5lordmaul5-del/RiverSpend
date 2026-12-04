-- SpaceSignals profile appearance: private photo storage + user-controlled hologram style.
create table if not exists public.rs_signals_profile_appearance (
  user_id uuid primary key references auth.users(id) on delete cascade,
  avatar_kind text not null default 'preset' check (avatar_kind in ('preset','photo')),
  avatar_preset text not null default '🌊',
  avatar_path text,
  beam_color text not null default 'cyan' check (beam_color in ('red','blue','green','yellow','cyan')),
  updated_at timestamptz not null default now()
);
alter table public.rs_signals_profile_appearance enable row level security;
drop policy if exists "Signals appearance readable by authenticated members" on public.rs_signals_profile_appearance;
create policy "Signals appearance readable by authenticated members"
 on public.rs_signals_profile_appearance for select to authenticated using (true);
drop policy if exists "Signals users insert own appearance" on public.rs_signals_profile_appearance;
create policy "Signals users insert own appearance"
 on public.rs_signals_profile_appearance for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "Signals users update own appearance" on public.rs_signals_profile_appearance;
create policy "Signals users update own appearance"
 on public.rs_signals_profile_appearance for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
grant select,insert,update on public.rs_signals_profile_appearance to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('signals-avatars','signals-avatars',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Signals avatar images readable by members" on storage.objects;
create policy "Signals avatar images readable by members"
 on storage.objects for select to authenticated using (bucket_id='signals-avatars');
drop policy if exists "Signals users upload own avatar" on storage.objects;
create policy "Signals users upload own avatar"
 on storage.objects for insert to authenticated with check (bucket_id='signals-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Signals users update own avatar" on storage.objects;
create policy "Signals users update own avatar"
 on storage.objects for update to authenticated using (bucket_id='signals-avatars' and (storage.foldername(name))[1]=auth.uid()::text)
 with check (bucket_id='signals-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Signals users delete own avatar" on storage.objects;
create policy "Signals users delete own avatar"
 on storage.objects for delete to authenticated using (bucket_id='signals-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
