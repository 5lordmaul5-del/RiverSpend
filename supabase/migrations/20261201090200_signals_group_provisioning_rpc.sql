create or replace function public.signals_create_group(p_name text, p_member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
 v_uid uuid := auth.uid();
 v_name text := trim(coalesce(p_name,''));
 v_members uuid[];
 v_first uuid;
 v_conversation uuid;
begin
 if v_uid is null then raise exception 'authentication required'; end if;
 if v_name='' or length(v_name)>80 then raise exception 'group name must be 1-80 characters'; end if;
 if p_member_ids is null then raise exception 'members required'; end if;
 select array_agg(distinct x order by x) into v_members
 from unnest(p_member_ids) x
 where x is not null and x<>v_uid;
 if v_members is null or cardinality(v_members)<1 or cardinality(v_members)>49 then raise exception 'group must have 2-50 total members'; end if;
 if exists(select 1 from unnest(v_members) x where not exists(select 1 from auth.users u where u.id=x)) then raise exception 'unknown member'; end if;
 v_first:=v_members[1];
 insert into public.rs_chat_conversations(created_by,participant_one,participant_two,conversation_type,group_name,group_created_at)
 values(v_uid,v_uid,v_first,'group',v_name,now()) returning id into v_conversation;
 insert into public.rs_chat_conversation_members(conversation_id,user_id,member_role)
 values(v_conversation,v_uid,'owner');
 insert into public.rs_chat_conversation_members(conversation_id,user_id,member_role)
 select v_conversation,x,'member' from unnest(v_members) x
 on conflict(conversation_id,user_id) do nothing;
 return v_conversation;
end;
$$;
revoke all on function public.signals_create_group(text,uuid[]) from public;
grant execute on function public.signals_create_group(text,uuid[]) to authenticated;

drop policy if exists rs_chat_conversations_insert_participant on public.rs_chat_conversations;
create policy rs_chat_conversations_insert_participant
 on public.rs_chat_conversations for insert to authenticated
 with check (created_by=auth.uid() and auth.uid() in (participant_one,participant_two) and conversation_type='direct');