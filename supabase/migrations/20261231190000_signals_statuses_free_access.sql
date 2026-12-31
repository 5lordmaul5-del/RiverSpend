-- SpaceSignals: make 24-hour statuses available without a lifetime/Premium unlock.
-- Keep RLS and per-user ownership; only remove the entitlement predicate.
alter table public.rs_chat_statuses enable row level security;

drop policy if exists "Signals statuses visible while active" on public.rs_chat_statuses;
drop policy if exists "Users create own Signals statuses" on public.rs_chat_statuses;
drop policy if exists "Users delete own Signals statuses" on public.rs_chat_statuses;
drop policy if exists "Users update own Signals statuses" on public.rs_chat_statuses;

create policy "Signals statuses visible while active" on public.rs_chat_statuses
  for select to authenticated using (expires_at > now());

create policy "Users create own Signals statuses" on public.rs_chat_statuses
  for insert to authenticated with check (user_id = auth.uid());

create policy "Users delete own Signals statuses" on public.rs_chat_statuses
  for delete to authenticated using (user_id = auth.uid());

create policy "Users update own Signals statuses" on public.rs_chat_statuses
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Signals status media read authenticated" on storage.objects;
drop policy if exists "Signals status media upload own" on storage.objects;
drop policy if exists "Signals status media delete own" on storage.objects;

create policy "Signals status media read authenticated" on storage.objects
  for select to authenticated using (bucket_id = 'signals-status-media');

create policy "Signals status media upload own" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'signals-status-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Signals status media delete own" on storage.objects
  for delete to authenticated using (
    bucket_id = 'signals-status-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
