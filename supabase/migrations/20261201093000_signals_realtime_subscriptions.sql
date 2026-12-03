-- Add the Signals tables consumed by realtime subscriptions to the publication.
DO $signals_realtime$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='rs_chat_statuses') THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rs_chat_statuses;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='rs_chat_enigma_consents') THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rs_chat_enigma_consents;
 END IF;
END
$signals_realtime$;
