-- LiveKit host lifecycle: a room becomes live only after a host token is issued.
alter table public.rs_scrollchat_live_rooms drop constraint if exists rs_scrollchat_live_rooms_status_check;
alter table public.rs_scrollchat_live_rooms add constraint rs_scrollchat_live_rooms_status_check check (status in ('scheduled','live','closed'));
drop policy if exists "Hosts close their own ScrollChat live rooms" on public.rs_scrollchat_live_rooms;
create policy "Hosts manage lifecycle of their own ScrollChat live rooms" on public.rs_scrollchat_live_rooms
  for update to authenticated using (auth.uid() = host_id)
  with check (auth.uid() = host_id and status in ('live','closed'));
comment on column public.rs_scrollchat_live_rooms.status is 'scheduled=prepared, live=host connected to LiveKit, closed=host ended the room';
