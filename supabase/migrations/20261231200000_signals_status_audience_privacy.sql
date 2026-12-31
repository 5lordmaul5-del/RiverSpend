-- SpaceSignals status audiences: privacy enforced by RLS, not only by the UI.
alter table public.rs_chat_statuses
  add column if not exists audience_mode text not null default 'everyone'
    check (audience_mode in ('everyone','contacts','selected','except')),
  add column if not exists audience_user_ids uuid[] not null default '{}'::uuid[];

create or replace function public.signals_can_view_status(p_status_id uuid, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rs_chat_statuses s
    where s.id = p_status_id
      and s.expires_at > now()
      and (
        s.user_id = p_viewer
        or s.audience_mode = 'everyone'
        or (s.audience_mode = 'selected' and p_viewer = any(s.audience_user_ids))
        or (s.audience_mode = 'except' and not (p_viewer = any(s.audience_user_ids)))
        or (
          s.audience_mode = 'contacts'
          and exists (
            select 1
            from public.rs_chat_conversations c
            where c.conversation_type = 'direct'
              and (
                (c.participant_one = s.user_id and c.participant_two = p_viewer)
                or (c.participant_two = s.user_id and c.participant_one = p_viewer)
              )
          )
        )
      )
  );
$$;

revoke all on function public.signals_can_view_status(uuid,uuid) from public;
grant execute on function public.signals_can_view_status(uuid,uuid) to authenticated;

drop policy if exists "Signals statuses visible while active" on public.rs_chat_statuses;
create policy "Signals statuses visible to selected audience" on public.rs_chat_statuses
for select to authenticated
using (public.signals_can_view_status(id, auth.uid()));

drop policy if exists "Signals status media read authenticated" on storage.objects;
create policy "Signals status media read by audience" on storage.objects
for select to authenticated
using (
  bucket_id = 'signals-status-media'
  and exists (
    select 1 from public.rs_chat_statuses s
    where s.media_path = storage.objects.name
      and public.signals_can_view_status(s.id, auth.uid())
  )
);
