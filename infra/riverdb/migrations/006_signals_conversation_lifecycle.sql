-- Complete the core conversation lifecycle for SpaceSignals.
-- Direct conversations are unique per normalized user pair. Group membership
-- changes are performed by the server adapter in explicit transactions.
BEGIN;

ALTER TABLE signals.conversations
  ADD COLUMN IF NOT EXISTS direct_user_low uuid REFERENCES identity.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS direct_user_high uuid REFERENCES identity.users(id) ON DELETE RESTRICT;

-- Backfill only unambiguous legacy direct conversations with exactly two
-- active members. Ambiguous historical rows remain untouched and are not
-- treated as canonical direct conversations.
WITH direct_pairs AS (
  SELECT c.id,
         min(cm.user_id::text)::uuid AS user_low,
         max(cm.user_id::text)::uuid AS user_high
    FROM signals.conversations c
    JOIN signals.conversation_members cm ON cm.conversation_id = c.id
   WHERE c.conversation_type = 'direct' AND cm.left_at IS NULL
   GROUP BY c.id
  HAVING count(*) = 2
)
UPDATE signals.conversations c
   SET direct_user_low = p.user_low,
       direct_user_high = p.user_high
  FROM direct_pairs p
 WHERE c.id = p.id
   AND c.direct_user_low IS NULL
   AND c.direct_user_high IS NULL;

ALTER TABLE signals.conversations
  ADD CONSTRAINT signals_direct_pair_shape CHECK (
    (conversation_type = 'direct'
      AND ((direct_user_low IS NULL AND direct_user_high IS NULL)
        OR (direct_user_low IS NOT NULL AND direct_user_high IS NOT NULL
            AND direct_user_low < direct_user_high)))
    OR
    (conversation_type = 'group'
      AND direct_user_low IS NULL AND direct_user_high IS NULL)
  );

CREATE UNIQUE INDEX IF NOT EXISTS signals_direct_pair_unique_idx
  ON signals.conversations(direct_user_low, direct_user_high)
  WHERE conversation_type = 'direct'
    AND direct_user_low IS NOT NULL
    AND direct_user_high IS NOT NULL;

CREATE INDEX IF NOT EXISTS signals_members_conversation_active_idx
  ON signals.conversation_members(conversation_id, joined_at, user_id)
  WHERE left_at IS NULL;

CREATE OR REPLACE FUNCTION signals.enforce_conversation_member_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, signals
AS $$
DECLARE
  v_type text;
  v_owner_count integer;
BEGIN
  SELECT conversation_type INTO v_type
    FROM signals.conversations WHERE id = COALESCE(NEW.conversation_id, OLD.conversation_id);

  IF TG_OP = 'DELETE' THEN
    IF OLD.member_role = 'owner' THEN
      RAISE EXCEPTION 'conversation owner cannot be deleted'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.member_role = 'owner' AND
     (NEW.member_role <> 'owner' OR NEW.left_at IS NOT NULL) THEN
    SELECT count(*) INTO v_owner_count
      FROM signals.conversation_members
     WHERE conversation_id = OLD.conversation_id
       AND member_role = 'owner' AND left_at IS NULL;
    IF v_owner_count <= 1 THEN
      RAISE EXCEPTION 'conversation must retain an active owner'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS signals_member_owner_guard ON signals.conversation_members;
CREATE TRIGGER signals_member_owner_guard
BEFORE UPDATE OR DELETE ON signals.conversation_members
FOR EACH ROW EXECUTE FUNCTION signals.enforce_conversation_member_mutation();

GRANT SELECT, INSERT, UPDATE ON signals.conversations TO riverdb_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON signals.conversation_members TO riverdb_app;

INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('006', 'Complete direct and group conversation lifecycle')
ON CONFLICT (version) DO NOTHING;

COMMIT;
