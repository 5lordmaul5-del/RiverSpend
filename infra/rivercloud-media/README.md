# RiverCloud Media — foundation

RiverCloud Media is a self-hostable, S3-compatible media service intended to remove the Supabase Free 50 MB global upload ceiling from ScrollChat. This first foundation targets video objects up to **4 GiB (4,294,967,296 bytes)** using multipart uploads. SpaceSignals currently caps individual videos at 2 GiB.

## What is included

- MinIO object storage with a persistent Docker volume.
- Private Redis-backed BullMQ queue and an isolated FFmpeg worker container (single-job concurrency by default).
- Compression profiles targeting 500 MiB, 250 MiB and 50 MiB; the worker rejects impossible size targets and keeps the original object.
- Compression job endpoints: `POST /v1/compress/jobs` and `POST /v1/compress/jobs/status`.
- Private bucket `rivercloud-media`; anonymous access is explicitly disabled.
- Authenticated Node API for creating, signing multipart parts, completing, and aborting uploads.
- 16 MiB upload parts; 4 GiB requires 256 parts.
- Caddy HTTPS gateway exposes API and signed S3 paths; API and MinIO themselves are not published directly to the host.
- Caddy provides the public HTTPS gateway for both the authenticated API and signed S3 upload/playback URLs; MinIO and the API remain on a private Docker network.
- No public MinIO ports, no public bucket, no production secrets, and no deployment.

## Start in an isolated Linux host

1. Install Docker Engine and Docker Compose.
2. Copy the template: `cp infra/rivercloud-media/.env.example infra/rivercloud-media/.env`, then replace every placeholder with long random secrets.
3. From the repository root, run `docker compose --env-file infra/rivercloud-media/.env -f infra/rivercloud-media/docker-compose.yml up -d --build`. The explicit `--env-file` is required because the configuration file is inside a subdirectory.
4. Create a DNS A/AAAA record for `RIVERCLOUD_DOMAIN` pointing to the host's public IP; allow inbound TCP 80/443 (and UDP 443 for HTTP/3). Caddy obtains and renews the HTTPS certificate automatically.
5. Check `https://RIVERCLOUD_DOMAIN/health`.

Required environment variables: `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` (at least 32 random characters), `RIVERCLOUD_API_TOKEN` (at least 32 random characters), and `RIVERCLOUD_DOMAIN` (a public DNS name pointing to the host running RiverCloud). `ALLOWED_ORIGIN` must be the exact trusted app origin. 

## API contract

All routes except `GET /health` require `Authorization: Bearer <RIVERCLOUD_API_TOKEN>`.

- `POST /v1/uploads`: JSON `{ "fileName": "clip.mp4", "contentType": "video/mp4", "size": 123456 }`; returns upload ID, object key, part size and count.
- `POST /v1/uploads/part-url`: JSON `{ "key": "...", "uploadId": "...", "partNumber": 1 }`; returns a 15-minute signed URL for that part.
- `POST /v1/uploads/complete`: JSON `{ "key": "...", "uploadId": "...", "parts": [{ "partNumber": 1, "etag": "\"...\"" }] }`.
- `POST /v1/uploads/abort`: JSON `{ "key": "...", "uploadId": "..." }`.

The browser uploads each part directly to the signed MinIO URL and sends the ETags to the completion route. The API token must never be embedded in browser JavaScript. Production integration requires a server-side adapter that authenticates the SpaceSignals user and authorizes ownership of each upload. The current shared-token API is a staging foundation, not a public multi-user production API.

## Compression behavior and limits

The worker downloads the private source object, probes its duration, computes a bitrate budget, transcodes to H.264/AAC MP4 with FFmpeg, validates the output size, and stores a new private object under the same owner's key prefix. A completed job returns the new `outputKey`, which must be passed through the authenticated app adapter's read authorization before playback. The original is not deleted. The 500/250/50 MiB values are targets; very long or difficult sources can make a target impossible, in which case the job fails rather than silently exceeding it. The current worker/API queue endpoints are infrastructure-level routes behind the shared RiverCloud bearer token; they must only be called by a server-side app adapter after verifying the user's Supabase session and ownership. The SpaceSignals and ScrollChat adapters are not yet wired to these compression endpoints.

## Important boundaries

- ScrollChat's development branch now routes video uploads and playback through the RiverCloud adapter; this foundation still needs a provisioned HTTPS gateway, database migration, secrets, and a real multi-user browser test before release.
- MinIO is private and is not exposed directly. Caddy is attached to the private storage network and proxies the S3-compatible paths over HTTPS; the DNS name must point to the host.
- 4 GiB is an application target, not a guarantee of available disk space, network throughput, or sustained performance.
- Server-side compression starts after the original upload completes. It reduces stored and subsequently delivered bytes, but does not reduce the initial upload duration. Client-side/native pre-compression remains a separate future optimization.
- MinIO root credentials are used by the API in this initial isolated prototype; before production, create a restricted service account and add quotas, lifecycle cleanup, malware scanning, rate limits, audit logs, and backup/restore tests.
- This is not a cloud provider magically included in the repository: it must run on a host with at least the required free disk space. No host has been provisioned and no billable service has been enabled.
