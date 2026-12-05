# RiverLive — RiverSpend real-time media platform

RiverLive is the planned first-party media platform behind RiverMeet in SpaceSignals.

## Current milestone: control-plane scaffold

This folder contains the RiverLive control service plus the first optional media-plane component: a mediasoup SFU worker and WebRTC router. Set `RIVERLIVE_MEDIA_ENABLED=true` to start the worker. This milestone initializes the SFU core and now includes an internal WebRTC transport/track lifecycle API (`createWebRtcTransport`, DTLS connect, audio/video produce and consume, and deterministic resource cleanup). It is **not yet** a client-callable media service: authenticated signaling, room-to-media session binding, browser integration, public ICE/TURN configuration and real-device media tests remain outstanding. It is not yet a replacement for LiveKit.

Run locally:

```sh
docker compose up --build
curl http://127.0.0.1:8787/healthz
```

With media disabled, the health response identifies `mode: control-plane-scaffold` and `mediaEngine: not-configured`. With `RIVERLIVE_MEDIA_ENABLED=true`, the service starts a mediasoup worker and router and reports `mediaEngine: mediasoup-ready`. A ready router or tested transport API is not a claim that clients can exchange media: the API is not yet exposed through authenticated signaling, and ICE addressing, UDP exposure, TURN, room/participant binding, browser publish/subscribe and real-device tests remain pending. Do not enable this on a public host until its UDP range and announced public IP are configured.

## Target architecture

- **RiverMeet**: existing SpaceSignals user interface.
- **RiverLive Control**: authenticated room lifecycle, participant authorization, moderation and short-lived join grants.
- **RiverLive Media**: an SFU media plane, initially evaluated with mediasoup, deployed independently from the Next.js app.
- **RiverTurn**: TURN/STUN connectivity for restrictive NATs and mobile networks.
- **RiverLive Observability**: health, capacity, packet loss, latency and incident metrics without logging media content.

## Security and rollout rules

1. Never expose signing keys or TURN shared secrets to browsers.
2. Authenticate every room action and verify active group membership server-side.
3. Keep room and participant identities scoped to the RiverSpend account and conversation.
4. Enforce owner/admin moderation on the server, not only in the UI.
5. Apply rate limits, room capacity limits and short-lived credentials.
6. Keep the existing LiveKit integration available as a fallback during migration.
7. Do not route production traffic to RiverLive until two-user and multi-user device tests pass.
8. No production secrets, database migrations, DNS changes or deployments are part of this scaffold.

## Media-engine transport lifecycle milestone

`src/media-engine.mjs` now creates WebRTC transports with explicitly supplied listen IPs and UDP/TCP preferences, connects DTLS, publishes audio/video producers, consumes compatible remote producers, and closes media resources with the engine. The API rejects invalid listen IPs, unknown transports and incompatible consume requests. Unit tests use fake mediasoup objects: they verify lifecycle contracts and cleanup, but do not prove packet flow or browser interoperability.

The caller must supply a server-controlled `listenIps` configuration, including `announcedAddress` when behind NAT. Never accept listen IPs or public addresses from a browser. Do not enable the media worker on a public host until the UDP range, public address and firewall are configured.

## Authenticated media-session boundary

`src/media-session-service.mjs` now binds the media-engine transport lifecycle to an authenticated SpaceSignals room service. Each request first renews/validates the participant's persisted room presence; send and receive transports are scoped to the server-authenticated user and room. Producers are registered to their originating room and user, and consumers can only subscribe to another participant's producer in the same room. Consumer resume and participant cleanup are scoped to the owning session. ICE listen addresses are injected by server configuration and are never accepted from client payloads.

The service is an application boundary with mocked unit tests. It is not yet exposed as an HTTP/WebSocket signaling endpoint, and the media worker is not wired into the production SpaceSignals runtime. A real network call has not been demonstrated.

## Authenticated HTTP media signaling contract

`src/media-http-handler.mjs` now provides a POST-only room-scoped signaling handler for transport creation/DTLS connection, track produce/consume/resume, and participant cleanup. It authenticates before dispatch, takes user identity only from the server authentication adapter, validates the room UUID and action, rejects unknown payload fields (including client-supplied user/role/participant identity), bounds request size, and returns non-cacheable JSON. The handler is dependency-injected and tested with mocked authentication/media services; it is not yet mounted in the deployed SpaceSignals API runtime.

## Next implementation increments

1. Bind authenticated SpaceSignals principals and persisted room membership to per-room/per-participant media sessions.
2. Expose a signaling endpoint that verifies every request before calling the media-engine API.
3. Configure RiverTurn credentials and production ICE addressing without exposing shared secrets.
4. Integrate the browser client in RiverMeet behind a feature flag, retaining LiveKit fallback.
5. Run two-user and multi-user browser/mobile media tests, reconnect, NAT traversal, moderation and load/failure tests.


## Room lifecycle milestone (process-local prototype)

The room registry now models create/join/leave and owner/admin mute authorization.
It accepts a trusted principal object from a future authentication adapter; it does
not authenticate users itself and must never receive identity fields copied from
an untrusted client request. The registry is in-memory, so rooms disappear when
the process restarts and are not shared across instances. It is a tested domain
prototype, not a production room service. Next: connect the principal to the
existing RiverSpend identity and active group-membership checks, add durable
storage and multi-instance coordination, then wire authenticated signaling.


## SpaceSignals identity adapter

`src/space-signals-auth.mjs` resolves a trusted Supabase-authenticated user
into a RiverLive principal only after checking that the conversation is a group
and that the user has an active membership (`left_at IS NULL`). The caller must
supply the user returned by the existing server-side `getSignalsUser` helper;
request-body identity and role fields are never trusted. Database errors fail
closed. This adapter is not yet wired to a public RiverLive HTTP/WebSocket
endpoint, and no endpoint is exposed by this milestone.


## Authenticated room service integration

`src/space-signals-rooms.mjs` composes the active-membership resolver with
the room registry for create/join/leave/mute operations. Each operation checks
the current authenticated user against the target room's SpaceSignals group.
This is an application-service layer with unit tests; it is not yet exposed as
an HTTP/WebSocket endpoint. The backing room registry is still process-local.


## Durable room persistence milestone (not yet activated)

- `src/supabase-room-store.mjs` implements a server-only Supabase RPC adapter.
- `src/persistent-space-signals-rooms.mjs` composes that store with the
  active SpaceSignals membership resolver.
- `sql/room-persistence-contract.sql` is a **review-only SQL contract**, not an
  applied migration. It defines durable room/participant tables, RLS enabled
  with no direct client grants, and SECURITY INVOKER RPCs restricted to
  `service_role`. Join capacity is checked while locking the room row.
- Unit tests use a mocked Supabase client; they do not prove the schema exists
  or that a live database accepts the SQL.

Activation is intentionally blocked until the project is available, the SQL is
reviewed and tested locally, an official migration is generated using
`supabase migration new riverlive_room_persistence`, and the migration is
explicitly approved and applied. No live database, credentials, or production
data were changed in this milestone.


## RiverMeet durable-room wiring and concurrency guard

The current SpaceSignals RiverMeet client now looks up an active RiverLive room
for its group, creates one when none exists, joins an existing room, and records
a leave when the user exits. LiveKit remains the audio/video transport; this
change does not claim that RiverLive carries media.

The review-only SQL contract now adds a partial unique index so a group can have
at most one active RiverLive room. The create RPC uses that uniqueness rule to
resolve simultaneous creators to the same room, and the join RPC preserves the
original owner role. Static contract tests cover these rules.

This is still not activated against Supabase: both SQL copies are review-only,
not an approved/applied migration. The tests use mocks/static assertions; a real
PostgreSQL concurrency test, authenticated two-user end-to-end test, and CI run
on the latest commit are still required. No live database or deployment changed.


## RiverMeet reconnect heartbeat

RiverMeet now sends an authenticated participant heartbeat every 20 seconds while
connected. The server verifies the current SpaceSignals group membership and
updates `last_seen_at` through a service-role-only RPC. A failed heartbeat shows
a connection warning without immediately discarding the meeting. When LiveKit
disconnects, the UI offers the normal re-entry flow, which looks up and rejoins
the existing active RiverLive room.

Unmounting the meeting UI no longer sends an intentional room-leave command;
this avoids closing an owner-led room merely because the page was refreshed or
the component was removed. The explicit “Esci dal meeting” and “Chiudi” actions
still record a leave (and the owner intentionally closes the room).

The heartbeat is not yet a full stale-participant garbage collector. Expiring
abandoned presence, automatic media reconnect behavior, and multi-device
recovery still require dedicated integration tests. SQL remains review-only, is kept outside the deployable Supabase migrations folder,
and has not been applied to Supabase.


### Presence recovery and stale-session expiry

- Clients send authenticated presence heartbeats every 20 seconds.
- Active-room lookup runs the service-role-only `riverlive_find_active_room` RPC after the caller's current group membership is verified.
- The default stale grace period is 90 seconds (three missed heartbeats plus buffer); the RPC accepts only 60–600 seconds.
- Stale participant rows are marked as left. The room is closed only when no active participants remain; an owner going offline does not close a room while another participant is still present.
- If the owner returns while the room remains active, the existing owner role is preserved by the join RPC. If every participant has been stale beyond the grace period, the room is closed and a fresh meeting is created on the next start.
- Cleanup is demand-driven on authenticated room lookup, not a background cron. This SQL remains review-only and must be copied into a reviewed local migration and tested before any live database application.


Presence cleanup and heartbeat renewal both lock the parent room row before changing participant presence. This gives lookup cleanup, heartbeat, join and leave a consistent room-first lock order, preventing a concurrent valid heartbeat from being expired by the same cleanup pass.


## Dedicated authenticated media runtime (not publicly activated)

The standalone Node runtime now composes the Supabase service-role room store,
active SpaceSignals group-membership resolver, authenticated bearer-token
verification, per-participant media sessions and the HTTP signaling handler.
When `RIVERLIVE_MEDIA_ENABLED=true`, startup fails closed unless all of the
following are configured server-side:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`)
- `RIVERLIVE_LISTEN_IP` (bind/listen interface address)
- `RIVERLIVE_ANNOUNCED_ADDRESS` (publicly reachable media address)

The RTC UDP range is controlled by `RIVERLIVE_RTC_MIN_PORT` and
`RIVERLIVE_RTC_MAX_PORT`. The media HTTP routes are
`POST /rooms/:roomId/media/:action`. Health reports
`authenticated-media-runtime` only after the SFU and authenticated application
boundary have both initialized.

This is a runtime wiring milestone, not proof of network media. It has not
been deployed or exposed publicly. The host still needs firewall/UDP mapping,
a public announced address, TURN/STUN configuration, TLS/reverse proxy and
real two-device browser tests. Do not set the enable flag on a public host
until those prerequisites and secrets are provisioned in that host's secret
manager. The Supabase room SQL contract remains review-only and unapplied.
