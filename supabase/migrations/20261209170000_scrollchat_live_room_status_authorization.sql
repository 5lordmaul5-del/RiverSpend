-- Restrict client-side room lifecycle updates.
-- Authenticated hosts may close their own rooms, but only the trusted
-- server-side LiveKit API (service role) may transition a room to 'live'.
drop policy if exists "Hosts manage lifecycle of their own ScrollChat live rooms"
  on public.rs_scrollchat_live_rooms;
drop policy if exists "Hosts close their own ScrollChat live rooms"
  on public.rs_scrollchat_live_rooms;
create policy "Hosts close their own ScrollChat live rooms"
  on public.rs_scrollchat_live_rooms
  for update to authenticated
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id and status = 'closed');

comment on policy "Hosts close their own ScrollChat live rooms"
  on public.rs_scrollchat_live_rooms is
  'Authenticated hosts may close their own room. The live transition is server-only.';
