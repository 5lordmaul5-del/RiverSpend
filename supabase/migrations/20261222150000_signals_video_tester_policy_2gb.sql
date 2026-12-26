-- SpaceSignals open tester mode: allow private video attachments up to 2 GiB.
-- Preserve conversation membership and sender-folder ownership checks.
-- Keep the bucket private; do not alter any other product or bucket.
DROP POLICY IF EXISTS "Signals members can upload conversation media" ON storage.objects;
CREATE POLICY "Signals members can upload conversation media"
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'signals-private-media'
  AND signals_is_active_member_text((storage.foldername(name))[1], auth.uid())
  AND (storage.foldername(name))[2] = auth.uid()::text
  AND (
    signals_has_lifetime_unlock(auth.uid())
    OR (
      lower(coalesce(metadata->>'mimetype', '')) LIKE 'image/%'
      AND coalesce((metadata->>'size')::bigint, 0) <= 10485760
    )
    OR (
      lower(coalesce(metadata->>'mimetype', '')) LIKE 'video/%'
      AND coalesce((metadata->>'size')::bigint, 0) <= 2147483648
    )
  )
);

DROP POLICY IF EXISTS "Signals members can read conversation media" ON storage.objects;
CREATE POLICY "Signals members can read conversation media"
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'signals-private-media'
  AND signals_is_active_member_text((storage.foldername(name))[1], auth.uid())
  AND (
    signals_has_lifetime_unlock(auth.uid())
    OR (
      lower(coalesce(metadata->>'mimetype', '')) LIKE 'image/%'
      AND coalesce((metadata->>'size')::bigint, 0) <= 10485760
    )
    OR (
      lower(coalesce(metadata->>'mimetype', '')) LIKE 'video/%'
      AND coalesce((metadata->>'size')::bigint, 0) <= 2147483648
    )
  )
);
