-- Signals core relational foundation, reconstructed from read-only catalog inspection.
-- This migration must precede device-key/consent, group, receipt and WebRTC migrations.
-- No production records, users, messages, or secrets are copied.

create table if not exists public.rs_chat_conversations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  participant_one uuid not null references auth.users(id) on delete cascade,
  participant_two uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  conversation_type text not null default 'direct'
    check (conversation_type in ('direct','group')),
  group_name text,
  group_created_at timestamptz,
  constraint rs_chat_creator_is_participant check (created_by in (participant_one,participant_two)),
  constraint rs_chat_distinct_participants check (participant_one <> participant_two)
);

create table if not exists public.rs_chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  message_type text not null default 'text',
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size bigint,
  metadata jsonb not null default '{}'::jsonb,
  constraint rs_chat_body_not_empty check (length(btrim(body)) > 0),
  constraint rs_chat_body_max_length check (length(body) <= 5000)
);

create table if not exists public.rs_chat_statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  caption text not null default '',
  media_path text,
  media_type text not null default 'text'
    check (media_type in ('text','image','video')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create index if not exists rs_chat_conversations_participants_idx
  on public.rs_chat_conversations(participant_one,participant_two);
create index if not exists rs_chat_messages_conversation_created_idx
  on public.rs_chat_messages(conversation_id,created_at desc);
create index if not exists rs_chat_messages_sender_idx
  on public.rs_chat_messages(sender_id,created_at desc);
create index if not exists rs_chat_statuses_user_created_idx
  on public.rs_chat_statuses(user_id,created_at desc);
create index if not exists rs_chat_statuses_expiry_idx
  on public.rs_chat_statuses(expires_at);

alter table public.rs_chat_conversations enable row level security;
alter table public.rs_chat_messages enable row level security;
alter table public.rs_chat_statuses enable row level security;

grant select,insert,update,delete on public.rs_chat_conversations to authenticated;
grant select,insert,update,delete on public.rs_chat_messages to authenticated;
grant select,insert,update,delete on public.rs_chat_statuses to authenticated;

drop policy if exists rs_chat_conversations_insert_participant on public.rs_chat_conversations;
create policy rs_chat_conversations_insert_participant
  on public.rs_chat_conversations for insert to authenticated
  with check (
    created_by = auth.uid()
    and auth.uid() in (participant_one,participant_two)
    and conversation_type = 'direct'
  );
drop policy if exists rs_chat_conversations_select_participant on public.rs_chat_conversations;
create policy rs_chat_conversations_select_participant
  on public.rs_chat_conversations for select to authenticated
  using (auth.uid() in (participant_one,participant_two));

drop policy if exists rs_chat_messages_select_participant on public.rs_chat_messages;
create policy rs_chat_messages_select_participant
  on public.rs_chat_messages for select to authenticated
  using (exists (
    select 1 from public.rs_chat_conversations c
    where c.id = conversation_id and auth.uid() in (c.participant_one,c.participant_two)
  ));
drop policy if exists rs_chat_messages_insert_sender on public.rs_chat_messages;
create policy rs_chat_messages_insert_sender
  on public.rs_chat_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.rs_chat_conversations c
      where c.id = conversation_id and auth.uid() in (c.participant_one,c.participant_two)
    )
  );

drop policy if exists "Signals statuses visible while active" on public.rs_chat_statuses;
create policy "Signals statuses visible while active"
  on public.rs_chat_statuses for select to authenticated using (expires_at > now());
drop policy if exists "Users create own Signals statuses" on public.rs_chat_statuses;
create policy "Users create own Signals statuses"
  on public.rs_chat_statuses for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Users update own Signals statuses" on public.rs_chat_statuses;
create policy "Users update own Signals statuses"
  on public.rs_chat_statuses for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Users delete own Signals statuses" on public.rs_chat_statuses;
create policy "Users delete own Signals statuses"
  on public.rs_chat_statuses for delete to authenticated using (user_id = auth.uid());
