-- ScrollChat private direct messages. Apply only after reviewing in the feature branch.
create table if not exists public.rs_scrollchat_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  constraint rs_scrollchat_no_self_message check (sender_id <> recipient_id)
);
create index if not exists rs_scrollchat_messages_sender_created_idx on public.rs_scrollchat_messages(sender_id, created_at desc);
create index if not exists rs_scrollchat_messages_recipient_created_idx on public.rs_scrollchat_messages(recipient_id, created_at desc);
alter table public.rs_scrollchat_messages enable row level security;
drop policy if exists "Users read their own ScrollChat messages" on public.rs_scrollchat_messages;
create policy "Users read their own ScrollChat messages" on public.rs_scrollchat_messages for select to authenticated using (auth.uid() = sender_id or auth.uid() = recipient_id);
drop policy if exists "Users send ScrollChat messages as themselves" on public.rs_scrollchat_messages;
create policy "Users send ScrollChat messages as themselves" on public.rs_scrollchat_messages for insert to authenticated with check (auth.uid() = sender_id and sender_id <> recipient_id);
grant select, insert on public.rs_scrollchat_messages to authenticated;
