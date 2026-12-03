# RiverCloud CDN transfer foundation

## Goal
Provide one reusable, backend-neutral transfer layer for authorized RiverSpend ecosystem content: Signals attachments, Shop media, licensed Streaming assets and RiverSSAI packages.

## Implemented in this increment
- Deterministic SHA-256 manifest for bounded files (maximum 512 MiB).
- 1 MiB default chunks, configurable from 64 KiB to 8 MiB.
- Chunk offsets, lengths and hashes for resumable/parallel transport adapters.
- Strict chunk ordering, length, per-chunk hash and final-file hash verification.
- No public file endpoint, no anonymous upload, no storage credentials, no production CDN configuration.

## Target architecture
1. Private origin storage: canonical encrypted/object storage with access checks.
2. Transfer manifest: signed, short-lived authorization binds object ID, user, allowed operation, expiry and manifest digest.
3. Edge cache: cache only immutable, authorized public/licensed objects; private Signals objects remain private and use short-lived scoped URLs or authenticated proxy reads.
4. Client: bounded parallel chunk requests, resume only after manifest revalidation, verify each chunk and whole-file hash before exposing the file.
5. Abuse controls: per-user concurrency, bandwidth and size limits; rate limits; MIME/content validation; malware scanning where applicable; audit events and revocation.
6. Delivery adapters: start with an existing CDN/object-storage provider, then evaluate self-hosted regional cache nodes only after measured demand.

## Security and legal boundaries
- Never cache private chat attachments in a shared public cache.
- Do not bypass DRM, access controls or copyright restrictions; serve only user-owned, licensed or otherwise authorized content.
- Do not expose origin credentials or storage keys to browsers.
- Do not enable peer-to-peer redistribution by default. Any future P2P mode requires explicit opt-in, authorization checks and privacy review.

## Current status
The chunk-manifest and integrity primitives are implemented as a library with automated tests. No CDN provider, edge nodes, public transfer API, storage bucket or production routing has been provisioned. Performance claims require real network benchmarks and are not yet established.
