ALTER TABLE public.rs_chat_conversations DROP CONSTRAINT IF EXISTS rs_chat_pair_unique;
CREATE UNIQUE INDEX IF NOT EXISTS rs_chat_direct_pair_unique ON public.rs_chat_conversations(participant_one,participant_two) WHERE conversation_type='direct';
