# RiverCloud with Cloudflare R2 (temporary object storage)

This deployment keeps RiverCloud's API, Redis and FFmpeg worker on a Linux host and uses Cloudflare R2 for S3-compatible object storage. R2 is storage only: it does not run the RiverCloud API, Redis or FFmpeg worker.

## Prerequisites

- A Linux host with Docker Engine and Docker Compose, persistent disk for Redis and FFmpeg temporary files, and inbound TCP 80/443.
- A Cloudflare account and an R2 bucket.
- An R2 S3 API token scoped only to the RiverCloud bucket, with object read/write permissions.
- A DNS record for RIVERCLOUD_DOMAIN pointing to the Linux host.
- No credentials committed to Git or placed in browser code.

## Configure

1. Create an R2 bucket named as configured by R2_BUCKET.
2. Create an R2 API token restricted to that bucket. Keep the access key and secret private.
3. Copy `.env.r2.example` to `.env.r2` and set the R2 endpoint, bucket, credentials, API token, domain and exact app origin.
4. Configure the bucket's CORS policy to allow the exact app origin and PUT/GET/HEAD, with ETag exposed. The RiverCloud API also attempts to set this policy at startup; verify it in the R2 dashboard.
5. Point the media subdomain to the Linux host and ensure ports 80/443 reach Caddy.
6. Start the stack from the repository root:

```sh
docker compose --env-file infra/rivercloud-media/.env.r2 \
  -f infra/rivercloud-media/docker-compose.yml \
  -f infra/rivercloud-media/docker-compose.r2.yml \
  up -d --build
```

7. Check https://RIVERCLOUD_DOMAIN/health. This only confirms API health, not end-to-end video upload or playback.

## Important limits and release gates

- R2 stores objects; it does not provide compute. The Linux host is still required for API, Redis and FFmpeg.
- The API creates multipart upload URLs against the R2 S3 endpoint. Browser uploads go directly to R2 using short-lived signed URLs; the RiverCloud bearer token remains server-side.
- Keep the bucket private. Playback must use short-lived signed URLs issued only after the app adapter verifies the user's Supabase session and ownership.
- Test multipart upload, abort, completion, signed playback, CORS and compression against a real R2 bucket before enabling production traffic.
- Confirm current R2 pricing, free-tier eligibility, request limits and storage needs in the Cloudflare dashboard before use. Do not assume the free allowance covers production traffic.
- This overlay does not provision a host, DNS, Cloudflare account, bucket, credentials or Vercel environment variables. It does not make RiverCloud live by itself.
- The current FFmpeg worker accepts source videos up to 2 GiB and uses temporary disk. Ensure the host has enough free disk and memory for concurrent operations; keep concurrency at one until measured.
