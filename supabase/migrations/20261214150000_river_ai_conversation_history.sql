-- RiverSSAI conversation history: private to the authenticated owner account.
create table if not exists public.river_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Nuova conversazione',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint river_ai_conversations_messages_array check (jsonb_typeof(messages) = 'array'),
  constraint river_ai_conversations_title_length check (char_length(title) <= 160)
);

create index if not exists river_ai_conversations_user_updated_idx
  on public.river_ai_conversations (user_id, updated_at desc);

alter table public.river_ai_conversations enable row level security;

drop policy if exists "Users read own RiverSSAI conversations" on public.river_ai_conversations;
create policy "Users read own RiverSSAI conversations"
  on public.river_ai_conversations for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users create own RiverSSAI conversations" on public.river_ai_conversations;
create policy "Users create own RiverSSAI conversations"
  on public.river_ai_conversations for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own RiverSSAI conversations" on public.river_ai_conversations;
create policy "Users update own RiverSSAI conversations"
  on public.river_ai_conversations for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own RiverSSAI conversations" on public.river_ai_conversations;
create policy "Users delete own RiverSSAI conversations"
  on public.river_ai_conversations for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.river_ai_conversations to authenticated;
