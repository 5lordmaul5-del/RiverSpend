-- Owner-only editing and recall for RiverSpend Social Network posts and comments.
ALTER TABLE public.rs_social_posts
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.rs_social_comments
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION public.rs_social_edit_post(p_post_id uuid, p_title text, p_body text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  IF length(coalesce(p_title,'')) > 160 OR length(coalesce(p_body,'')) > 5000 OR
     (length(btrim(coalesce(p_title,'')))=0 AND length(btrim(coalesce(p_body,'')))=0) THEN
    RAISE EXCEPTION 'invalid post content';
  END IF;
  UPDATE public.rs_social_posts
     SET title=nullif(btrim(coalesce(p_title,'')),''), body=btrim(coalesce(p_body,'')), edited_at=now()
   WHERE id=p_post_id AND user_id=v_uid AND deleted_at IS NULL;
  RETURN FOUND;
END; $$;

CREATE OR REPLACE FUNCTION public.rs_social_recall_post(p_post_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  UPDATE public.rs_social_posts
     SET title='Contenuto eliminato', body='', external_url=null, preview_image_url=null, deleted_at=now(), edited_at=null
   WHERE id=p_post_id AND user_id=v_uid AND deleted_at IS NULL;
  RETURN FOUND;
END; $$;

CREATE OR REPLACE FUNCTION public.rs_social_edit_comment(p_comment_id uuid, p_body text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  IF p_body IS NULL OR length(btrim(p_body))=0 OR length(p_body)>2000 THEN RAISE EXCEPTION 'invalid comment'; END IF;
  UPDATE public.rs_social_comments SET body=btrim(p_body), edited_at=now()
   WHERE id=p_comment_id AND user_id=v_uid AND deleted_at IS NULL;
  RETURN FOUND;
END; $$;

CREATE OR REPLACE FUNCTION public.rs_social_recall_comment(p_comment_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
  UPDATE public.rs_social_comments SET body='Commento eliminato', deleted_at=now(), edited_at=null
   WHERE id=p_comment_id AND user_id=v_uid AND deleted_at IS NULL;
  RETURN FOUND;
END; $$;

REVOKE ALL ON FUNCTION public.rs_social_edit_post(uuid,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rs_social_recall_post(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rs_social_edit_comment(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rs_social_recall_comment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rs_social_edit_post(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rs_social_recall_post(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rs_social_edit_comment(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rs_social_recall_comment(uuid) TO authenticated;
