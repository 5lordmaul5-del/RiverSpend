-- Minimal disposable PostgreSQL schema for executing the private tester migration.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text, phone text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create schema storage;
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text not null, name text not null);
create function storage.foldername(text) returns text[] language sql immutable as $$
  select string_to_array($1, '/')
$$;
create table public.signals_lifetime_unlocks (
  id uuid primary key default gen_random_uuid(), user_id uuid not null,
  product_code text not null, status text not null
);
create table public.rs_chat_conversations (
  id uuid primary key default gen_random_uuid(), created_by uuid not null,
  participant_one uuid not null, participant_two uuid not null, conversation_type text not null
);
create unique index rs_chat_direct_pair_uidx on public.rs_chat_conversations
  (least(participant_one, participant_two), greatest(participant_one, participant_two))
  where conversation_type = 'direct';
create table public.rs_chat_conversation_members (
  conversation_id uuid not null, user_id uuid not null,
  member_role text not null default 'member', left_at timestamptz,
  primary key (conversation_id, user_id)
);
create table public.rs_signals_profile_appearance (user_id uuid primary key);
create table public.rs_chat_call_signals (
  id uuid primary key default gen_random_uuid(), conversation_id uuid not null,
  sender_id uuid not null, recipient_id uuid not null, expires_at timestamptz not null
);
