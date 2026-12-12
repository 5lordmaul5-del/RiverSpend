# SpaceSignals RiverDB API bridge

The SpaceSignals page contains an opt-in adapter for the RiverDB API.

## Activation gate

Set `NEXT_PUBLIC_RIVERDB_SIGNALS_ENABLED=true` only in an isolated test deployment after the server runtime is configured with:

- `RIVERDB_DATABASE_URL` (private PostgreSQL connection string)
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`

The server validates the Supabase bearer token and resolves external user subjects to RiverDB identities. Never expose database URLs or Supabase admin keys as public environment variables.

The flag is intentionally off unless explicitly set to `true`. Do not enable it in production before two-account end-to-end testing.

## Currently routed through RiverDB

- Conversation list and direct/group conversation creation
- Group member list, add/remove, role changes and leave
- Message history with cursor pagination (up to 300 records per screen load)
- Text, sticker, location and money-intent messages
- Text edit/delete, read receipts and unread counters
- Cursor-based incremental message synchronization while the page is open (1.5-second foreground polling, resume/online recovery, and a two-minute replay overlap)

## Not yet routed

- File/media upload and signed media retrieval
- ENIGMA key exchange and encrypted messages
- Push notification dispatch for RiverDB messages

The UI blocks unsupported message paths in RiverDB mode rather than silently writing to the legacy Supabase chat tables. Profile lookup and avatar storage remain on Supabase.


## RiverDB incoming-call push

When a direct-call `invite` is persisted in RiverDB, the client requests
`POST /api/riverdb/signals/call-push-dispatch` with the returned signal ID.
The server verifies the caller's Supabase bearer token, resolves the sender's
RiverDB identity, and accepts only an unexpired invite created by that sender
for an active direct-conversation membership. It then resolves the recipient's
Supabase subject server-side and reuses the existing Web Push subscription and
deduplication tables.

The push contains only a generic incoming-call notice and the Signals URL.
It does not include SDP, ICE candidates, message content, database credentials,
or service-role credentials. Delivery is best-effort; the recipient retrieves
the actual call signaling envelope through the authenticated RiverDB polling
API after opening/resuming Signals. Push delivery still depends on valid VAPID
configuration and a registered browser/device subscription.


## Message attachments — isolated integration slice

`POST /api/riverdb/signals/messages` accepts optional attachment metadata alongside the message:

- `attachmentPath`: object path in the private `signals-private-media` bucket, constrained to `<conversation-id>/<verified-supabase-subject>/...`.
- `attachmentName`, `attachmentMime`, `attachmentSize`: validated display metadata.
- Supported message kinds: text, image, video, audio, file and sticker.
- Image limit: 10 MiB; video and general object limit: 50 MiB.
- The API derives sender identity from the verified bearer token; client-supplied sender IDs are ignored.
- Active conversation membership is checked before the message row is inserted.
- Existing RiverDB message listing returns the attachment fields; the current screen requests a short-lived signed URL from the existing private Supabase Storage bucket.

The screen first requests a server-issued signed upload ticket. The server verifies the caller's active RiverDB conversation membership and generates the object path under the authenticated Supabase subject's folder; the browser then uploads with that one-time token. Reads use a server-signed URL only after the API confirms active membership and that the message still references an attachment. Deleting a message tombstones its metadata and best-effort removes the private object. If a send response is ambiguous, the client retains the object so a retry cannot destroy an attachment whose message may already have committed; definitive rejection triggers authenticated cleanup.

This slice does **not** migrate object bytes out of Supabase Storage or complete ENIGMA key exchange/encrypted attachments. Binary bytes remain in the existing private Supabase Storage bucket, but direct browser storage-policy checks are bypassed only through short-lived server-issued upload/download signatures after RiverDB authorization. The RiverDB E2E validates metadata and membership against PostgreSQL; CI does not exercise a live Supabase Storage upload.


### Signed storage endpoints

- `POST /api/riverdb/signals/attachment-upload` — validates file metadata, verifies active RiverDB membership, generates a server-owned object path and returns a one-time Supabase Storage upload token.
- `POST /api/riverdb/signals/attachment-url` — accepts a message ID and returns a 15-minute signed URL only when the caller is an active member and the message still has an attachment.
- `POST /api/riverdb/signals/attachment-delete` — best-effort cleanup for an uncommitted upload; the path must be under the caller's own folder and the caller must remain an active member.

The catch-all route uses a server-only Supabase service key for signing/removal. The key is never sent to the browser. The legacy storage RLS helper is deliberately not reused for RiverDB conversation IDs because it queries the legacy Supabase membership table.


## RiverDB message Web Push

After a message is persisted by `POST /api/riverdb/signals/messages`, the browser requests `POST /api/riverdb/signals/message-push-dispatch` with the persisted message UUID.

The dispatch route authenticates the Supabase bearer token, resolves the sender's RiverDB identity and asks the database for active conversation members other than the sender. The lookup is sender-owned and excludes deleted messages and members who have left. Direct conversations and groups use the same path.

Each recipient subscription is claimed in `rs_signals_push_dispatches` with `event_kind='message'` and the message UUID, preventing duplicate notifications per subscription. Expired Web Push subscriptions (404/410) are removed; transient delivery failures release the dedupe claim for retry.

The notification is intentionally generic: it contains no message text, sender identity, group name, attachment path, image, audio, video, or encryption metadata. The existing service worker recognizes the `signals-message` kind and opens `/riverspace-signals`. No new migration is needed; the existing dispatch ledger supports the `message` event kind.

CI covers recipient authorization, sender ownership, duplicate claims, transient failures, expired subscriptions, notification payload privacy, and authenticated dispatch. It does not prove delivery to a real device or browser push subscription.


## Incremental message synchronization

The authenticated `GET /api/riverdb/signals/messages` endpoint accepts an optional ISO-8601 `since` cursor. When present, it returns messages created, edited, deleted, or marked read since that cursor, plus a server timestamp for the next poll. The query remains scoped to active conversation membership.

The client keeps a per-conversation cursor and merges updates by message UUID. A two-minute replay overlap protects against delayed commits and reconnect gaps; replay is idempotent. The active conversation is hydrated from its paginated history first, then incrementally synchronized every 1.5 seconds while the page is visible. Conversation lists and unread counts continue on a slower five-second refresh. Returning online or making the page visible triggers an immediate sync.

This is near-real-time polling, not a persistent WebSocket subscription. Background delivery remains the responsibility of generic Web Push. CI validates query scoping and cursor behavior; two real devices are still required to validate end-to-end delivery and timing.
