-- Enable Supabase Realtime delivery for ScrollChat private messages.
do $$
begin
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
