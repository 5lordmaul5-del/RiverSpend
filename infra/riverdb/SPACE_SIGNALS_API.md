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
- Five-second refresh loop while the page is open

## Not yet routed

- File/media upload and signed media retrieval
- ENIGMA key exchange and encrypted messages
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
