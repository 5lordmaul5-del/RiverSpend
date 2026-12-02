-- WebRTC signaling for direct RiverSpaceSignals calls.
-- Media remains peer-to-peer; only SDP/ICE negotiation messages pass through Supabase.
create table if not exists public.rs_chat_call_signals (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  call_id uuid not null,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('invite','accept','reject','busy','offer','answer','ice','hangup')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  constraint rs_chat_call_signals_no_self_call check (sender_id <> recipient_id),
  constraint rs_chat_call_signals_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint rs_chat_call_signals_payload_size check (pg_column_size(payload) <= 65536)
);

create index if not exists rs_chat_call_signals_recipient_created_idx
  on public.rs_chat_call_signals(recipient_id, created_at);

create index if not exists rs_chat_call_signals_call_id_idx
  on public.rs_chat_call_signals(call_id);

alter table public.rs_chat_call_signals enable row level security;

drop policy if exists signals_call_signals_receive on public.rs_chat_call_signals;
create policy signals_call_signals_receive
  on public.rs_chat_call_signals for select to authenticated
  using (recipient_id = auth.uid() and expires_at > now());

drop policy if exists signals_call_signals_send on public.rs_chat_call_signals;
create policy signals_call_signals_send
  on public.rs_chat_call_signals for insert to authenticated
  with check (
    sender_id = auth.uid()
    and recipient_id <> auth.uid()
    and expires_at > now()
    and expires_at <= now() + interval '10 minutes'
    and public.signals_is_active_member(conversation_id, auth.uid())
    and public.signals_is_active_member(conversation_id, recipient_id)
    and exists (
      select 1 from public.rs_chat_conversations c
      where c.id = conversation_id and c.conversation_type = 'direct'
        and recipient_id in (c.participant_one, c.participant_two)
        and sender_id in (c.participant_one, c.participant_two)
    )
  );

drop policy if exists signals_call_signals_delete_received on public.rs_chat_call_signals;
create policy signals_call_signals_delete_received
  on public.rs_chat_call_signals for delete to authenticated
  using (recipient_id = auth.uid() or (sender_id = auth.uid() and expires_at < now()));

grant select, insert, delete on public.rs_chat_call_signals to authenticated;

do $signals_call_realtime$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rs_chat_call_signals'
  ) then
    alter publication supabase_realtime add table public.rs_chat_call_signals;
  end if;
end
$signals_call_realtime$;

comment on table public.rs_chat_call_signals is
  'Short-lived WebRTC signaling envelopes only; audio/video media is exchanged peer-to-peer and is not stored here.';
