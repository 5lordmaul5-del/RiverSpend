# RiverCloud Media — foundation

RiverCloud Media is a self-hostable, S3-compatible media service intended to remove the Supabase Free 50 MB global upload ceiling from ScrollChat. This first foundation targets video objects up to **4 GiB (4,294,967,296 bytes)** using multipart uploads.

## What is included

- MinIO object storage with a persistent Docker volume.
- Private bucket `rivercloud-media`; anonymous access is explicitly disabled.
- Authenticated Node API for creating, signing multipart parts, completing, and aborting uploads.
- 16 MiB upload parts; 4 GiB requires 256 parts.
- API bound to host loopback only (`127.0.0.1:8788`).
- Public browser upload/playback URLs are signed against a separately configured HTTPS gateway (`S3_PUBLIC_ENDPOINT`); internal API operations continue using the private MinIO endpoint.
- No public MinIO ports, no public bucket, no production secrets, and no deployment.

## Start in an isolated Linux host

1. Install Docker Engine and Docker Compose.
2. Copy the template: `cp infra/rivercloud-media/.env.example infra/rivercloud-media/.env`, then replace every placeholder with long random secrets.
3. From the repository root, run `docker compose --env-file infra/rivercloud-media/.env -f infra/rivercloud-media/docker-compose.yml up -d --build`. The explicit `--env-file` is required because the configuration file is inside a subdirectory.
4. Check `curl http://127.0.0.1:8788/health`.

Required environment variables: `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` (at least 32 random characters), `RIVERCLOUD_API_TOKEN` (at least 32 random characters), and `S3_PUBLIC_ENDPOINT` (the externally reachable HTTPS S3 gateway that forwards requests to MinIO). `ALLOWED_ORIGIN` must be the exact trusted app origin. Do not set `S3_PUBLIC_ENDPOINT` to a Docker-only hostname or localhost.

## API contract

All routes except `GET /health` require `Authorization: Bearer <RIVERCLOUD_API_TOKEN>`.

- `POST /v1/uploads`: JSON `{ "fileName": "clip.mp4", "contentType": "video/mp4", "size": 123456 }`; returns upload ID, object key, part size and count.
- `POST /v1/uploads/part-url`: JSON `{ "key": "...", "uploadId": "...", "partNumber": 1 }`; returns a 15-minute signed URL for that part.
- `POST /v1/uploads/complete`: JSON `{ "key": "...", "uploadId": "...", "parts": [{ "partNumber": 1, "etag": "\"...\"" }] }`.
- `POST /v1/uploads/abort`: JSON `{ "key": "...", "uploadId": "..." }`.

The browser uploads each part directly to the signed MinIO URL and sends the ETags to the completion route. The API token must never be embedded in browser JavaScript. Production integration requires a server-side adapter that authenticates the SpaceSignals user and authorizes ownership of each upload. The current shared-token API is a staging foundation, not a public multi-user production API.

## Important boundaries

- ScrollChat's development branch now routes video uploads and playback through the RiverCloud adapter; this foundation still needs a provisioned HTTPS gateway, database migration, secrets, and a real multi-user browser test before release.
- MinIO is private and is not exposed publicly by this compose file. A trusted HTTPS gateway/reverse proxy must expose the S3-compatible API at `S3_PUBLIC_ENDPOINT`; the signed URL host must match that gateway.
- 4 GiB is an application target, not a guarantee of available disk space, network throughput, or sustained performance.
- MinIO root credentials are used by the API in this initial isolated prototype; before production, create a restricted service account and add quotas, lifecycle cleanup, malware scanning, rate limits, audit logs, and backup/restore tests.
- This is not a cloud provider magically included in the repository: it must run on a host with at least the required free disk space. No host has been provisioned and no billable service has been enabled.
