-- River Games: persistent invitations and safe turn-based mini-game state.
-- Commit-only migration; do not apply to a live project without the owner's deployment approval.
create table if not exists public.rs_signals_game_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.rs_chat_conversations(id) on delete cascade,
  game_key text not null check (game_key in ('tris','chess','checkers','connect-four','battleship','domino','memory','cards','poker','space-invaders','arcade-duel')),
  created_by uuid not null references auth.users(id) on delete cascade,
  opponent_id uuid references auth.users(id) on delete set null,
  mode text not null default 'duel' check (mode in ('duel','ai','random')),
  status text not null default 'invited' check (status in ('invited','active','paused','declined','finished','cancelled')),
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (opponent_id is null or opponent_id <> created_by)
);
create index if not exists rs_signals_game_sessions_conversation_updated on public.rs_signals_game_sessions(conversation_id,updated_at desc);
alter table public.rs_signals_game_sessions enable row level security;
drop policy if exists "Signals game participants read sessions" on public.rs_signals_game_sessions;
create policy "Signals game participants read sessions" on public.rs_signals_game_sessions for select to authenticated using (public.signals_is_active_member(conversation_id,auth.uid()) and (created_by=auth.uid() or opponent_id=auth.uid()));
drop policy if exists "Signals members create game invitations" on public.rs_signals_game_sessions;
create policy "Signals members create game invitations" on public.rs_signals_game_sessions for insert to authenticated with check (
 created_by=auth.uid() and public.signals_is_active_member(conversation_id,auth.uid())
 and opponent_id is not null and public.signals_is_active_member(conversation_id,opponent_id)
 and exists(select 1 from public.rs_chat_conversations c where c.id=conversation_id and c.conversation_type='direct')
);
revoke all on public.rs_signals_game_sessions from anon,authenticated;
grant select,insert on public.rs_signals_game_sessions to authenticated;

create or replace function public.signals_game_respond(p_game_id uuid,p_action text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_uid uuid:=auth.uid(); v_game public.rs_signals_game_sessions%rowtype;
begin
 if v_uid is null then raise exception 'authentication required'; end if;
 select * into v_game from public.rs_signals_game_sessions where id=p_game_id for update;
 if not found or v_uid not in (v_game.created_by,v_game.opponent_id) then raise exception 'game not found'; end if;
 if not public.signals_is_active_member(v_game.conversation_id,v_uid) then raise exception 'not an active conversation member'; end if;
 if p_action='accept' then
  if v_uid<>v_game.opponent_id or v_game.status<>'invited' then raise exception 'invitation cannot be accepted'; end if;
  update public.rs_signals_game_sessions set status='active',state=case when v_game.game_key='tris' then jsonb_build_object('board',jsonb_build_array('','','','','','','','',''),'turn',v_game.created_by::text) when v_game.game_key='connect-four' then jsonb_build_object('board',to_jsonb(array_fill(''::text,ARRAY[42])),'turn',v_game.created_by::text) else state end,updated_at=now() where id=p_game_id returning * into v_game;
 elsif p_action='decline' then
  if v_uid<>v_game.opponent_id or v_game.status<>'invited' then raise exception 'invitation cannot be declined'; end if;
  update public.rs_signals_game_sessions set status='declined',updated_at=now() where id=p_game_id returning * into v_game;
 elsif p_action='pause' then
  if v_game.status<>'active' then raise exception 'game is not active'; end if;
  update public.rs_signals_game_sessions set status='paused',updated_at=now() where id=p_game_id returning * into v_game;
 elsif p_action='resume' then
  if v_game.status<>'paused' then raise exception 'game is not paused'; end if;
  update public.rs_signals_game_sessions set status='active',updated_at=now() where id=p_game_id returning * into v_game;
 else raise exception 'unsupported game action'; end if;
 return jsonb_build_object('id',v_game.id,'status',v_game.status,'state',v_game.state);
end; $$;
revoke all on function public.signals_game_respond(uuid,text) from public,anon;
grant execute on function public.signals_game_respond(uuid,text) to authenticated;

create or replace function public.signals_game_ttt_move(p_game_id uuid,p_cell integer)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_uid uuid:=auth.uid(); v_game public.rs_signals_game_sessions%rowtype; v_board text[]; v_mark text; v_winner text:='';
begin
 if v_uid is null then raise exception 'authentication required'; end if;
 if p_cell<0 or p_cell>8 then raise exception 'invalid cell'; end if;
 select * into v_game from public.rs_signals_game_sessions where id=p_game_id for update;
 if not found or v_game.game_key<>'tris' or v_game.mode<>'duel' or v_game.status<>'active' then raise exception 'game is not playable'; end if;
 if v_uid not in (v_game.created_by,v_game.opponent_id) or not public.signals_is_active_member(v_game.conversation_id,v_uid) then raise exception 'not a game participant'; end if;
 if v_game.state->>'turn'<>v_uid::text then raise exception 'not your turn'; end if;
 select array_agg(value order by ordinality) into v_board from jsonb_array_elements_text(v_game.state->'board') with ordinality;
 if coalesce(array_length(v_board,1),0)<>9 or v_board[p_cell+1]<>'' then raise exception 'cell is not available'; end if;
 v_mark:=case when v_uid=v_game.created_by then 'X' else 'O' end; v_board[p_cell+1]:=v_mark;
 if (v_board[1]=v_mark and v_board[2]=v_mark and v_board[3]=v_mark) or (v_board[4]=v_mark and v_board[5]=v_mark and v_board[6]=v_mark) or (v_board[7]=v_mark and v_board[8]=v_mark and v_board[9]=v_mark) or (v_board[1]=v_mark and v_board[4]=v_mark and v_board[7]=v_mark) or (v_board[2]=v_mark and v_board[5]=v_mark and v_board[8]=v_mark) or (v_board[3]=v_mark and v_board[6]=v_mark and v_board[9]=v_mark) or (v_board[1]=v_mark and v_board[5]=v_mark and v_board[9]=v_mark) or (v_board[3]=v_mark and v_board[5]=v_mark and v_board[7]=v_mark) then v_winner:=v_uid::text;
 elsif array_position(v_board,'') is null then v_winner:='draw'; end if;
 update public.rs_signals_game_sessions set state=jsonb_build_object('board',to_jsonb(v_board),'turn',case when v_winner='' then (case when v_uid=v_game.created_by then v_game.opponent_id else v_game.created_by end)::text else '' end,'winner',v_winner),status=case when v_winner<>'' then 'finished' else 'active' end,updated_at=now() where id=p_game_id returning * into v_game;
 return jsonb_build_object('id',v_game.id,'status',v_game.status,'state',v_game.state);
end; $$;
revoke all on function public.signals_game_ttt_move(uuid,integer) from public,anon;
grant execute on function public.signals_game_ttt_move(uuid,integer) to authenticated;
do $games_realtime$
begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='rs_signals_game_sessions') then alter publication supabase_realtime add table public.rs_signals_game_sessions; end if;
end
$games_realtime$;


-- Atomic Connect Four move validation. Board is 6 rows x 7 columns, top to bottom.
create or replace function public.signals_game_connect_four_move(p_game_id uuid,p_column integer)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_uid uuid:=auth.uid();
 v_game public.rs_signals_game_sessions%rowtype;
 v_board text[];
 v_mark text;
 v_winner text:='';
 v_row integer;
 v_col integer;
 v_scan_row integer;
 v_dr integer;
 v_dc integer;
 v_r integer;
 v_c integer;
 v_count integer;
 v_step integer;
 v_full boolean:=true;
begin
 if v_uid is null then raise exception 'authentication required'; end if;
 if p_column<0 or p_column>6 then raise exception 'invalid column'; end if;
 select * into v_game from public.rs_signals_game_sessions where id=p_game_id for update;
 if not found or v_game.game_key<>'connect-four' or v_game.mode<>'duel' or v_game.status<>'active' then raise exception 'game is not playable'; end if;
 if v_uid not in (v_game.created_by,v_game.opponent_id) or not public.signals_is_active_member(v_game.conversation_id,v_uid) then raise exception 'not a game participant'; end if;
 if v_game.state->>'turn'<>v_uid::text then raise exception 'not your turn'; end if;
 select array_agg(value order by ordinality) into v_board from jsonb_array_elements_text(v_game.state->'board') with ordinality;
 if coalesce(array_length(v_board,1),0)<>42 then raise exception 'invalid board state'; end if;

 v_row:=0;
 for v_scan_row in reverse 6..1 loop
   if v_board[(v_scan_row-1)*7+p_column+1]='' then v_row:=v_scan_row; exit; end if;
 end loop;
 if v_row=0 then raise exception 'column is full'; end if;

 v_mark:=case when v_uid=v_game.created_by then 'R' else 'Y' end;
 v_board[(v_row-1)*7+p_column+1]:=v_mark;

 for v_dr,v_dc in select * from (values (0,1),(1,0),(1,1),(1,-1)) as directions(dr,dc) loop
   v_count:=1;
   for v_step in 1..3 loop
     v_r:=v_row+v_dr*v_step;
     v_c:=p_column+v_dc*v_step;
     if v_r between 1 and 6 and v_c between 0 and 6 and v_board[(v_r-1)*7+v_c+1]=v_mark then
       v_count:=v_count+1;
     else
       exit;
     end if;
   end loop;
   for v_step in 1..3 loop
     v_r:=v_row-v_dr*v_step;
     v_c:=p_column-v_dc*v_step;
     if v_r between 1 and 6 and v_c between 0 and 6 and v_board[(v_r-1)*7+v_c+1]=v_mark then
       v_count:=v_count+1;
     else
       exit;
     end if;
   end loop;
   if v_count>=4 then v_winner:=v_uid::text; exit; end if;
 end loop;

 for v_r in 1..42 loop
   if v_board[v_r]='' then v_full:=false; exit; end if;
 end loop;
 if v_winner='' and v_full then v_winner:='draw'; end if;

 update public.rs_signals_game_sessions
 set state=jsonb_build_object(
   'board',to_jsonb(v_board),
   'turn',case when v_winner='' then (case when v_uid=v_game.created_by then v_game.opponent_id else v_game.created_by end)::text else '' end,
   'winner',v_winner
 ),
 status=case when v_winner<>'' then 'finished' else 'active' end,
 updated_at=now()
 where id=p_game_id returning * into v_game;
 return jsonb_build_object('id',v_game.id,'status',v_game.status,'state',v_game.state);
end; $$;
revoke all on function public.signals_game_connect_four_move(uuid,integer) from public,anon;
grant execute on function public.signals_game_connect_four_move(uuid,integer) to authenticated;
