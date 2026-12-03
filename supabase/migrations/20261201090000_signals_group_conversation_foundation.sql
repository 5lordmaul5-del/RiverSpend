-- Signals group conversation foundation (additive; no existing rows are removed).
-- Group creation and messaging UI are intentionally gated until membership-based
-- authorization is enforced across conversation/message/storage policies.
alter table public.rs_chat_conversations
  add column if not exists conversation_type text not null default 'direct'
    check (conversation_type in ('direct','group')),
  add column if not exists group_name text,
  add column if not exists group_created_at timestamptz;

create table if not exists public.rs_chat_conversation_members (
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (conversation_id, user_id)
);

create index if not exists rs_chat_members_user_active_idx
  on public.rs_chat_conversation_members(user_id, conversation_id)
  where left_at is null;

alter table public.rs_chat_conversation_members enable row level security;

-- Seed legacy direct chats so future membership-aware authorization can use one model.
insert into public.rs_chat_conversation_members (conversation_id,user_id,member_role)
select c.id, p.user_id, case when p.user_id=c.created_by then 'owner' else 'member' end
from public.rs_chat_conversations c
cross join lateral (values (c.participant_one),(c.participant_two)) as p(user_id)
where p.user_id is not null
on conflict (conversation_id,user_id) do nothing;

drop policy if exists "Signals members read own memberships" on public.rs_chat_conversation_members;
create policy "Signals members read own memberships"
  on public.rs_chat_conversation_members for select to authenticated
  using (auth.uid() = user_id);

grant select on public.rs_chat_conversation_members to authenticated;

-- No client insert/update/delete membership policies yet: group membership must
-- be provisioned by a validated server-side flow, not arbitrary client writes.
