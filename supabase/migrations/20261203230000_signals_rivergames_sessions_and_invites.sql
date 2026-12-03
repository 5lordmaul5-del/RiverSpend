-- RiverGames session and invitation foundation.
-- Additive only. This migration is not applied to the live Supabase project.

create table if not exists public.rs_signals_game_sessions (
  id uuid primary key default gen_random_uuid(),
  game_key text not null check (game_key in (
    'tic_tac_toe','connect_four','checkers','chess','battleship','memory',
    'dominoes','scala_quaranta','social_poker','space_invaders_duo','space_invaders_squad'
  )),
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  status text not null default 'invited'
    check (status in ('invited','active','paused','completed','cancelled')),
  mode text not null default 'friend' check (mode in ('friend','random','ai')),
  created_by uuid not null references auth.users(id) on delete cascade,
  current_turn_user_id uuid references auth.users(id) on delete set null,
  state_version bigint not null default 0 check (state_version >= 0),
  game_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.rs_signals_game_players (
  session_id uuid not null references public.rs_signals_game_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat smallint not null check (seat between 1 and 4),
  player_type text not null default 'user' check (player_type in ('user','ai')),
  status text not null default 'invited' check (status in ('invited','accepted','declined','left')),
  joined_at timestamptz,
  left_at timestamptz,
  primary key (session_id,user_id),
  unique (session_id,seat)
);

create table if not exists public.rs_signals_game_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.rs_signals_game_sessions(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('invite','accept','decline','pause','resume','move','complete','leave')),
  payload jsonb not null default '{}'::jsonb,
  state_version bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists rs_signals_game_sessions_conversation_idx
  on public.rs_signals_game_sessions(conversation_id, updated_at desc);
create index if not exists rs_signals_game_players_user_idx
  on public.rs_signals_game_players(user_id, status);
create index if not exists rs_signals_game_events_session_idx
  on public.rs_signals_game_events(session_id,id);

alter table public.rs_signals_game_sessions enable row level security;
alter table public.rs_signals_game_players enable row level security;
alter table public.rs_signals_game_events enable row level security;

drop policy if exists "RiverGames participants read sessions" on public.rs_signals_game_sessions;
create policy "RiverGames participants read sessions"
  on public.rs_signals_game_sessions for select to authenticated
  using (exists (
    select 1 from public.rs_signals_game_players p
    where p.session_id = id and p.user_id = auth.uid()
      and p.status in ('invited','accepted')
  ));

drop policy if exists "RiverGames users read own player rows" on public.rs_signals_game_players;
create policy "RiverGames users read own player rows"
  on public.rs_signals_game_players for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "RiverGames participants read events" on public.rs_signals_game_events;
create policy "RiverGames participants read events"
  on public.rs_signals_game_events for select to authenticated
  using (exists (
    select 1 from public.rs_signals_game_players p
    where p.session_id = rs_signals_game_events.session_id and p.user_id = auth.uid()
      and p.status = 'accepted'
  ));

grant select on public.rs_signals_game_sessions, public.rs_signals_game_players,
  public.rs_signals_game_events to authenticated;
grant usage, select on sequence public.rs_signals_game_events_id_seq to authenticated;

create or replace function public.rs_signals_game_invite(
  p_conversation_id uuid,
  p_game_key text,
  p_invitee_id uuid
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_session uuid;
  v_conversation public.rs_chat_conversations%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_invitee_id is null or p_invitee_id = v_user then raise exception 'Invalid invitee'; end if;
  if p_game_key not in ('tic_tac_toe','connect_four','checkers','chess','battleship','memory','dominoes','scala_quaranta','social_poker','space_invaders_duo','space_invaders_squad') then
    raise exception 'Unsupported game';
  end if;

  select * into v_conversation
  from public.rs_chat_conversations c
  where c.id = p_conversation_id
    and c.conversation_type = 'direct'
    and (c.participant_one = v_user or c.participant_two = v_user)
    and (c.participant_one = p_invitee_id or c.participant_two = p_invitee_id);

  if not found then raise exception 'Both players must belong to this direct conversation'; end if;

  insert into public.rs_signals_game_sessions
    (game_key,conversation_id,status,mode,created_by,current_turn_user_id)
  values (p_game_key,p_conversation_id,'invited','friend',v_user,v_user)
  returning id into v_session;

  insert into public.rs_signals_game_players(session_id,user_id,seat,status,joined_at)
  values (v_session,v_user,1,'accepted',now()),
         (v_session,p_invitee_id,2,'invited',null);

  insert into public.rs_signals_game_events(session_id,actor_user_id,event_type,payload)
  values (v_session,v_user,'invite',jsonb_build_object('game_key',p_game_key));

  return v_session;
end;
$$;

create or replace function public.rs_signals_game_respond(
  p_session_id uuid,
  p_accept boolean
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_status text;
  v_creator uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select s.status,s.created_by into v_status,v_creator
  from public.rs_signals_game_sessions s
  join public.rs_signals_game_players p on p.session_id=s.id
  where s.id=p_session_id and p.user_id=v_user and p.status='invited'
  for update of s;

  if not found or v_status <> 'invited' then raise exception 'Invitation not available'; end if;

  if p_accept then
    update public.rs_signals_game_players
      set status='accepted',joined_at=now()
      where session_id=p_session_id and user_id=v_user and status='invited';
    update public.rs_signals_game_sessions
      set status='active',updated_at=now(),state_version=state_version+1
      where id=p_session_id;
    insert into public.rs_signals_game_events(session_id,actor_user_id,event_type)
      values (p_session_id,v_user,'accept');
  else
    update public.rs_signals_game_players
      set status='declined',left_at=now()
      where session_id=p_session_id and user_id=v_user and status='invited';
    update public.rs_signals_game_sessions
      set status='cancelled',updated_at=now(),state_version=state_version+1
      where id=p_session_id;
    insert into public.rs_signals_game_events(session_id,actor_user_id,event_type)
      values (p_session_id,v_user,'decline');
  end if;
  return true;
end;
$$;

revoke all on function public.rs_signals_game_invite(uuid,text,uuid) from public;
revoke all on function public.rs_signals_game_respond(uuid,boolean) from public;
grant execute on function public.rs_signals_game_invite(uuid,text,uuid) to authenticated;
grant execute on function public.rs_signals_game_respond(uuid,boolean) to authenticated;
