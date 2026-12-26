-- SpaceSignals V2 isolated schema. No legacy tables or user data are touched.
create extension if not exists pgcrypto;

create table if not exists public.ss_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Membro',
  avatar_url text,
  presence text not null default 'offline' check (presence in ('online','away','busy','offline')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ss_conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','group','business')),
  title text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ss_members (
  conversation_id uuid not null references public.ss_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id,user_id)
);
create table if not exists public.ss_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ss_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id),
  body text not null default '',
  message_type text not null default 'text' check (message_type in ('text','image','video','audio','file','system')),
  attachment_path text,
  reply_to uuid references public.ss_messages(id) on delete set null,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ss_message_content check (length(body) <= 12000)
);
create index if not exists ss_messages_conversation_created on public.ss_messages(conversation_id,created_at desc);
create table if not exists public.ss_statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '',
  media_path text,
  expires_at timestamptz not null default now()+interval '24 hours',
  created_at timestamptz not null default now()
);
create table if not exists public.ss_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.ss_org_members (
  organization_id uuid not null references public.ss_organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','manager','member','viewer')),
  primary key (organization_id,user_id)
);
create table if not exists public.ss_meetings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.ss_conversations(id) on delete cascade,
  organization_id uuid references public.ss_organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  title text not null default 'Meeting SpaceSignals',
  provider_room text,
  starts_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.ss_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_secret text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.ss_audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  organization_id uuid references public.ss_organizations(id) on delete set null,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.ss_profiles enable row level security;
alter table public.ss_conversations enable row level security;
alter table public.ss_members enable row level security;
alter table public.ss_messages enable row level security;
alter table public.ss_statuses enable row level security;
alter table public.ss_organizations enable row level security;
alter table public.ss_org_members enable row level security;
alter table public.ss_meetings enable row level security;
alter table public.ss_push_subscriptions enable row level security;
alter table public.ss_audit_events enable row level security;

drop policy if exists ss_profiles_read on public.ss_profiles;
create policy ss_profiles_read on public.ss_profiles for select to authenticated using (true);
drop policy if exists ss_profiles_self_write on public.ss_profiles;
create policy ss_profiles_self_write on public.ss_profiles for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

drop policy if exists ss_members_read_self on public.ss_members;
create policy ss_members_read_self on public.ss_members for select to authenticated using (user_id=auth.uid());
drop policy if exists ss_conversations_read_member on public.ss_conversations;
create policy ss_conversations_read_member on public.ss_conversations for select to authenticated using (exists(select 1 from public.ss_members m where m.conversation_id=id and m.user_id=auth.uid()));
drop policy if exists ss_messages_read_member on public.ss_messages;
create policy ss_messages_read_member on public.ss_messages for select to authenticated using (exists(select 1 from public.ss_members m where m.conversation_id=ss_messages.conversation_id and m.user_id=auth.uid()));
drop policy if exists ss_messages_insert_member on public.ss_messages;
create policy ss_messages_insert_member on public.ss_messages for insert to authenticated with check (sender_id=auth.uid() and exists(select 1 from public.ss_members m where m.conversation_id=ss_messages.conversation_id and m.user_id=auth.uid()));
drop policy if exists ss_messages_update_sender on public.ss_messages;
create policy ss_messages_update_sender on public.ss_messages for update to authenticated using (sender_id=auth.uid()) with check (sender_id=auth.uid());

drop policy if exists ss_statuses_read_auth on public.ss_statuses;
create policy ss_statuses_read_auth on public.ss_statuses for select to authenticated using (expires_at>now());
drop policy if exists ss_statuses_owner_write on public.ss_statuses;
create policy ss_statuses_owner_write on public.ss_statuses for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

drop policy if exists ss_org_members_read_self on public.ss_org_members;
create policy ss_org_members_read_self on public.ss_org_members for select to authenticated using (user_id=auth.uid());
drop policy if exists ss_org_read_member on public.ss_organizations;
create policy ss_org_read_member on public.ss_organizations for select to authenticated using (exists(select 1 from public.ss_org_members m where m.organization_id=id and m.user_id=auth.uid()));
drop policy if exists ss_meetings_read_member on public.ss_meetings;
create policy ss_meetings_read_member on public.ss_meetings for select to authenticated using (
  (conversation_id is not null and exists(select 1 from public.ss_members m where m.conversation_id=ss_meetings.conversation_id and m.user_id=auth.uid()))
  or (organization_id is not null and exists(select 1 from public.ss_org_members m where m.organization_id=ss_meetings.organization_id and m.user_id=auth.uid()))
);
drop policy if exists ss_meetings_insert_creator on public.ss_meetings;
create policy ss_meetings_insert_creator on public.ss_meetings for insert to authenticated with check (created_by=auth.uid());
drop policy if exists ss_push_self on public.ss_push_subscriptions;
create policy ss_push_self on public.ss_push_subscriptions for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists ss_audit_read_owner on public.ss_audit_events;
create policy ss_audit_read_owner on public.ss_audit_events for select to authenticated using (actor_id=auth.uid());

grant select,insert,update,delete on public.ss_profiles,public.ss_members,public.ss_conversations,public.ss_messages,public.ss_statuses,public.ss_organizations,public.ss_org_members,public.ss_meetings,public.ss_push_subscriptions to authenticated;
grant select on public.ss_audit_events to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.ss_messages;
exception when duplicate_object or undefined_object then null;
end $$;
