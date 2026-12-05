-- ScrollChat Live room directory and ownership controls.
-- These records represent prepared rooms, not active media broadcasts.
create table if not exists public.rs_scrollchat_live_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  description text not null default '' check (char_length(description) <= 300),
  status text not null default 'scheduled' check (status in ('scheduled','closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists rs_scrollchat_live_rooms_created_idx on public.rs_scrollchat_live_rooms(created_at desc);
alter table public.rs_scrollchat_live_rooms enable row level security;
drop policy if exists "ScrollChat live rooms are publicly readable" on public.rs_scrollchat_live_rooms;
create policy "ScrollChat live rooms are publicly readable" on public.rs_scrollchat_live_rooms for select to anon, authenticated using (true);
drop policy if exists "Users prepare their own ScrollChat live rooms" on public.rs_scrollchat_live_rooms;
create policy "Users prepare their own ScrollChat live rooms" on public.rs_scrollchat_live_rooms for insert to authenticated with check (auth.uid() = host_id and status = 'scheduled');
drop policy if exists "Hosts close their own ScrollChat live rooms" on public.rs_scrollchat_live_rooms;
create policy "Hosts close their own ScrollChat live rooms" on public.rs_scrollchat_live_rooms for update to authenticated using (auth.uid() = host_id) with check (auth.uid() = host_id and status = 'closed');
grant select on public.rs_scrollchat_live_rooms to anon, authenticated;
grant insert, update on public.rs_scrollchat_live_rooms to authenticated;
comment on table public.rs_scrollchat_live_rooms is 'ScrollChat Live room metadata only. A scheduled room is not a live audio/video broadcast.';
