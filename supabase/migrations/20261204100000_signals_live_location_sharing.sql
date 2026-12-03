-- Live location sharing for direct RiverSpaceSignals conversations.
create table if not exists public.rs_chat_live_locations (
  id uuid primary key,
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m integer check (accuracy_m is null or accuracy_m >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 hour'),
  stopped_at timestamptz,
  constraint rs_chat_live_locations_distinct_users check (sender_id <> recipient_id)
);

create index if not exists rs_chat_live_locations_conversation_idx
  on public.rs_chat_live_locations (conversation_id, updated_at desc);
create index if not exists rs_chat_live_locations_recipient_idx
  on public.rs_chat_live_locations (recipient_id, expires_at);

alter table public.rs_chat_live_locations enable row level security;

drop policy if exists "signals live location participants read" on public.rs_chat_live_locations;
create policy "signals live location participants read"
  on public.rs_chat_live_locations for select to authenticated
  using ((auth.uid() = sender_id or auth.uid() = recipient_id) and expires_at > now());

drop policy if exists "signals live location sender insert" on public.rs_chat_live_locations;
create policy "signals live location sender insert"
  on public.rs_chat_live_locations for insert to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.rs_chat_conversations c
      where c.id = conversation_id
        and c.conversation_type = 'direct'
        and (
          (c.participant_one = auth.uid() and c.participant_two = recipient_id)
          or (c.participant_two = auth.uid() and c.participant_one = recipient_id)
        )
    )
  );

drop policy if exists "signals live location sender update" on public.rs_chat_live_locations;
create policy "signals live location sender update"
  on public.rs_chat_live_locations for update to authenticated
  using (auth.uid() = sender_id)
  with check (auth.uid() = sender_id and expires_at > now());

-- Clients may update coordinates and stop a share, but cannot redirect it to another user.
revoke update on public.rs_chat_live_locations from authenticated;
grant update (latitude, longitude, accuracy_m, updated_at, stopped_at)
  on public.rs_chat_live_locations to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rs_chat_live_locations'
  ) then
    alter publication supabase_realtime add table public.rs_chat_live_locations;
  end if;
end $$;
