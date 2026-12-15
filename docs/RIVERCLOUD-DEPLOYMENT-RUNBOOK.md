# RiverCloud — deployment runbook (phase 1)

## Scope and current boundary

This runbook deploys the existing Next.js RiverSpend application as a self-hosted Docker container behind Caddy. It is the first hosting migration step, not a complete replacement of Vercel, Supabase, GitHub, or external AI providers.

Keep the current production deployment available until the self-hosted instance passes the acceptance checks and data/session dependencies have been reviewed.

## Host requirements

- Linux VPS with a supported x86_64 or ARM64 Docker Engine installation.
- Public IPv4 address (or a correctly configured public IPv6 setup).
- A domain or subdomain whose DNS A/AAAA record points to this host.
- Firewall: allow inbound TCP 80 and 443; restrict SSH (22) to trusted administrator addresses where possible.
- Enough memory and disk for a Next.js production build and runtime. Size the host after measuring actual build/runtime usage; do not assume a phone or local development machine is a production server.

Install Docker Engine and the Docker Compose plugin from the official Docker instructions for the chosen Linux distribution. Do not expose the Docker daemon on a public TCP port.

## Prepare configuration

1. Clone the approved staging branch `feat/river-control-ai-foundation` onto the VPS.
2. Copy `.env.production.example` to `.env.production`.
3. Set `RIVER_DOMAIN` to the real host name.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the existing Supabase project's public client settings. These are embedded by Next.js during image build.
5. Set server-only values such as `SUPABASE_SERVICE_ROLE_KEY` and AI provider credentials only in the private host environment file. Never commit them or print them in logs.
6. Confirm the DNS record resolves to the VPS before starting Caddy.

The publishable Supabase key is intended for client use and is not a service-role secret. RLS and server authorization remain mandatory.

## Build and start

From the repository root on the VPS:

```bash
docker compose --env-file .env.production config
docker compose --env-file .env.production build --pull
docker compose --env-file .env.production up -d
docker compose ps
docker compose logs --tail=100 river-web river-edge
```

The `config` command validates Compose interpolation. Review its output privately and do not share rendered environment values.

## Acceptance checks

- `docker compose ps` shows both services running and `river-web` healthy.
- `curl -fsS http://127.0.0.1:3000/api/health` succeeds from inside the application container or an equivalent local health check.
- HTTPS works on the configured domain and Caddy has obtained a valid certificate.
- The homepage and static assets load.
- Login works with the existing Supabase project.
- A non-destructive authenticated API read succeeds.
- No service-role key or other secret appears in browser assets, container logs, or public responses.
- Review application logs for startup errors.

Do not switch the production domain until these checks pass and the owner explicitly approves the cutover.

## Rollback

Keep the existing Vercel deployment and DNS settings unchanged during initial validation. If the VPS fails acceptance, stop the test stack with:

```bash
docker compose down
```

Do not delete volumes or database data as part of rollback. The current Supabase database remains the source of truth in this phase.

## Dependencies that remain external after phase 1

- Supabase still provides authentication and database services.
- GitHub remains the source repository.
- The Ultron endpoint currently calls Vercel AI Gateway; this must be replaced or made configurable before claiming full Vercel independence.
- Payment providers still require separate contracts and credentials.

## Not included yet

- Automated off-site backups and tested restore.
- High availability, replication, disaster recovery, WAF/rate limiting, and centralized monitoring.
- RiverDatabase migration away from Supabase.
- RiverCode replacement for GitHub.
- Independent RiverAI gateway and model routing.
