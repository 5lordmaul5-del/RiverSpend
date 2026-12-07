# RiverDB / SpaceSignals compatibility audit

Date: 2026-12-07  
Scope: read-only comparison of the current SpaceSignals page and the RiverDB foundation on this branch. No Supabase data was queried or copied. No production service was changed.

## Executive result

**Not ready for a user-facing cutover.** RiverDB currently provides a useful foundation for identity mapping, direct/group conversation records, active memberships, text messages, attachment metadata fields, and per-user read receipts. The current SpaceSignals page uses a wider set of capabilities. Those capabilities must be modeled and tested before replacing its Supabase-backed data path.

## Current RiverDB coverage

| Capability | Current implementation | Assessment |
|---|---|---|
| Identity mapping | `identity.users`, `identity.external_identities`; server adapter resolves verified Supabase subject | Partial; authentication still depends on Supabase |
| Direct/group conversations | `signals.conversations`, `signals.conversation_members` | Schema exists; adapter currently lists conversations but does not create/manage them |
| Membership roles | owner/admin/member, active/left timestamps | Schema exists; no RiverDB group-management commands yet |
| Messages | `signals.messages`, sender membership trigger, timeline index | Partial; send/list text supported |
| Read receipts | `signals.message_reads`, membership trigger | Partial; mark-read supported; unread aggregation and full receipt sync not implemented |
| Attachment metadata | path/name/MIME/size columns on messages | Partial; no RiverDB object-storage upload, signed URL or deletion lifecycle |
| Authorization | adapter checks active membership for list/read; DB trigger guards sender/read-receipt inserts | Partial; no complete database row-level policy boundary or independent auth provider |

## SpaceSignals features observed in the current page

The page references these Supabase tables:

- `rs_chat_conversations`
- `rs_chat_conversation_members`
- `rs_chat_messages`
- `rs_chat_message_reads`
- `rs_chat_statuses`
- `rs_signals_profile_appearance`
- `rs_chat_enigma_consents`
- `rs_chat_device_keys`
- `rs_chat_call_signals`
- `profiles`

It also uses these Storage buckets:

- `signals-private-media` — private message attachments and media
- `signals-status-media` — status image/video media
- `signals-avatars` — profile avatar photos

Realtime channels observed include message, conversation, membership, status, call-signaling and ENIGMA-consent updates.

## Gaps to close before cutover

### P0 — core correctness and security

1. **Conversation lifecycle:** add and test create direct conversation, create group, add/remove member, leave group, role changes and ownership invariants. The current adapter has read/list/send/read-receipt methods only.
2. **Message lifecycle:** inspect and implement edit/delete semantics, stable client message IDs/idempotency and unread aggregation. The page currently deletes messages and uses stable IDs to reconcile uncertain insert outcomes.
3. **Storage lifecycle:** define private object storage, authorization, signed URL issuance, upload limits, orphan cleanup and deletion. A text column containing an object path is not a storage implementation.
4. **Identity/profile contract:** map display names and profile appearance without making RiverDB depend on public client-supplied identity data.
5. **Authorization boundary:** enforce membership and role checks for every read/write path, including group administration, status media, call signaling and key material. Do not rely only on browser filtering.

### P1 — feature parity

6. **ENIGMA consent:** persist per-conversation/per-user acceptance and revocation, with realtime-compatible change events.
7. **Device keys:** persist device identity/public-key metadata with safe rotation and access rules. Do not move private keys to the server.
8. **Call signaling:** model short-lived call events, sender/recipient scope, expiry, cleanup and reconnect rehydration.
9. **Statuses:** model expiry, visibility and media references; enforce access before returning signed media URLs.
10. **Realtime:** define an event/outbox contract for message, membership, conversation, status, consent and call updates. Database tables alone do not provide the current realtime behavior.

## Important implementation observations

- The current handler authenticates the incoming request through an injected `authenticate` dependency, then maps the verified Supabase user ID to a RiverDB identity. This is a transitional bridge, not independent authentication.
- `sendMessage` currently requires a non-empty text body. The UI also sends attachment-bearing messages and other message types; the contract must be checked so file-only messages are not rejected or partially persisted.
- The messages table has `read_at` and a separate `message_reads` table. Their relationship and migration semantics need one authoritative definition before unread counts are moved.
- The adapter currently exposes a narrow set of operations. It does not yet expose the full conversation/group administration, status, profile, ENIGMA, device-key, call-signaling or storage surface found in the page.
- Existing frontend calls still use Supabase. No frontend switch was made during this audit.

## Safe next implementation sequence

1. Write explicit contract tests for current message and membership behavior, including file-only message payloads and unauthorized access.
2. Add the missing core conversation/group lifecycle and idempotent message semantics in RiverDB, with database constraints and tests.
3. Add status/profile/ENIGMA/device-key/call-signaling models as separate increments.
4. Add private storage and realtime/outbox adapters with authorization tests.
5. Run isolated PostgreSQL integration tests, then two-distinct-user end-to-end tests in a disposable environment.
6. Only after parity and security review, plan a controlled migration/cutover. No automatic production cutover.

## Safety boundary

This audit is based on repository source inspection only. It did not connect to Supabase or any persistent database, read real user records, create credentials, deploy, merge, or modify production. PR #473 remains the working branch for the RiverDB foundation.
