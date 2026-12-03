-- Membership changes are published so removed/added users refresh their conversation list.
DO $signals_realtime$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='rs_chat_conversation_members') THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rs_chat_conversation_members;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='rs_chat_message_reads') THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rs_chat_message_reads;
 END IF;
END
$signals_realtime$;
