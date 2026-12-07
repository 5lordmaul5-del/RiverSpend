-- SpaceSignals authorization invariants enforced inside RiverDB.
-- The API must still authenticate callers; these triggers prevent inconsistent
-- relational writes if an adapter accidentally omits membership checks.
BEGIN;

CREATE OR REPLACE FUNCTION signals.enforce_message_sender_membership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, signals
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM signals.conversation_members m
    WHERE m.conversation_id = NEW.conversation_id
      AND m.user_id = NEW.sender_id
      AND m.left_at IS NULL
  ) THEN
    RAISE EXCEPTION 'message sender is not an active conversation member'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS signals_message_sender_membership_guard ON signals.messages;
CREATE TRIGGER signals_message_sender_membership_guard
BEFORE INSERT ON signals.messages
FOR EACH ROW EXECUTE FUNCTION signals.enforce_message_sender_membership();

CREATE OR REPLACE FUNCTION signals.enforce_read_receipt_membership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, signals
AS $$
DECLARE
  v_conversation_id uuid;
  v_sender_id uuid;
BEGIN
  SELECT m.conversation_id, m.sender_id
    INTO v_conversation_id, v_sender_id
  FROM signals.messages m
  WHERE m.id = NEW.message_id;

  IF v_conversation_id IS NULL THEN
    RAISE EXCEPTION 'message for read receipt does not exist'
      USING ERRCODE = '23503';
  END IF;

  IF NEW.user_id = v_sender_id THEN
    RAISE EXCEPTION 'sender cannot create a recipient read receipt'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM signals.conversation_members cm
    WHERE cm.conversation_id = v_conversation_id
      AND cm.user_id = NEW.user_id
      AND cm.left_at IS NULL
  ) THEN
    RAISE EXCEPTION 'read receipt user is not an active conversation member'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS signals_read_receipt_membership_guard ON signals.message_reads;
CREATE TRIGGER signals_read_receipt_membership_guard
BEFORE INSERT OR UPDATE OF message_id, user_id ON signals.message_reads
FOR EACH ROW EXECUTE FUNCTION signals.enforce_read_receipt_membership();

INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('004', 'Enforce active membership for message senders and read receipts')
ON CONFLICT (version) DO NOTHING;

COMMIT;
