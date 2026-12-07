\set ON_ERROR_STOP on
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
SELECT public.signals_edit_own_message('10000000-0000-4000-8000-000000000001','edited text');
RESET ROLE;
DO $$ BEGIN IF (SELECT body FROM public.rs_chat_messages WHERE id='10000000-0000-4000-8000-000000000001')<>'edited text' OR (SELECT edited_at IS NULL FROM public.rs_chat_messages WHERE id='10000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'sender edit did not persist'; END IF; END $$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
DO $$ BEGIN BEGIN PERFORM public.signals_edit_own_message('10000000-0000-4000-8000-000000000001','hijack'); RAISE EXCEPTION 'recipient unexpectedly edited sender message'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='recipient unexpectedly edited sender message' THEN RAISE; END IF; END; END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
DO $$ BEGIN
 BEGIN PERFORM public.signals_edit_own_message('10000000-0000-4000-8000-000000000002','decrypt me'); RAISE EXCEPTION 'ENIGMA unexpectedly editable'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='ENIGMA unexpectedly editable' THEN RAISE; END IF; END;
 BEGIN PERFORM public.signals_edit_own_message('10000000-0000-4000-8000-000000000003','inactive edit'); RAISE EXCEPTION 'inactive member unexpectedly edited'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='inactive member unexpectedly edited' THEN RAISE; END IF; END;
END $$;
SELECT public.signals_delete_own_message('10000000-0000-4000-8000-000000000001');
RESET ROLE;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.rs_chat_messages WHERE id='10000000-0000-4000-8000-000000000001' AND deleted_at IS NOT NULL AND body IS NULL AND attachment_path IS NULL AND attachment_name IS NULL AND attachment_mime IS NULL AND attachment_size IS NULL AND metadata='{}'::jsonb) THEN RAISE EXCEPTION 'soft delete did not clear payload'; END IF; END $$;
DO $$ BEGIN
 IF has_function_privilege('anon','public.signals_edit_own_message(uuid,text)','EXECUTE') OR has_function_privilege('anon','public.signals_delete_own_message(uuid)','EXECUTE') OR has_function_privilege('public','public.signals_edit_own_message(uuid,text)','EXECUTE') OR has_function_privilege('public','public.signals_delete_own_message(uuid)','EXECUTE') THEN RAISE EXCEPTION 'public/anon unexpectedly has RPC access'; END IF;
 IF NOT has_function_privilege('authenticated','public.signals_edit_own_message(uuid,text)','EXECUTE') OR NOT has_function_privilege('authenticated','public.signals_delete_own_message(uuid)','EXECUTE') THEN RAISE EXCEPTION 'authenticated missing RPC access'; END IF;
END $$;
