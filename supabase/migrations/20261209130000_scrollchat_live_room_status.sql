-- Allow the authenticated LiveKit lifecycle API to mark a prepared room as live.
-- The service-role API remains responsible for host authorization before this transition.
alter table public.rs_scrollchat_live_rooms
  drop constraint if exists rs_scrollchat_live_rooms_status_check;

alter table public.rs_scrollchat_live_rooms
  add constraint rs_scrollchat_live_rooms_status_check
  check (status in ('scheduled', 'live', 'closed'));

comment on column public.rs_scrollchat_live_rooms.status is
  'Room lifecycle: scheduled (prepared), live (active LiveKit broadcast), closed (ended).';
