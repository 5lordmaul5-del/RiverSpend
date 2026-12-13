-- Enable Supabase Realtime delivery for ScrollChat private-message inserts.
-- Message contents are still fetched separately under the table's RLS policies.
do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    raise exception 'Required publication supabase_realtime does not exist';
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rs_scrollchat_messages'
  ) then
    execute 'alter publication supabase_realtime add table public.rs_scrollchat_messages';
  end if;
end
$$;
