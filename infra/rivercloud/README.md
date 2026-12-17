# RiverSpend self-hosted foundation (local lab)

This is the first local, self-hosted infrastructure slice. It is a development/lab stack, not a production deployment.

## Services

- **RiverDB**: PostgreSQL 17, persistent Docker volume, bound to localhost port 5433.
- **RiverGit**: Forgejo Git service, persistent data volume, web UI at http://localhost:3001 and SSH at localhost:2222.
- **RiverCloud**: MinIO S3-compatible object storage, persistent data volume, API at http://localhost:9000 and console at http://localhost:9001.

All published ports bind to 127.0.0.1. The containers communicate on a private Docker bridge network. No router port-forwarding or public exposure is configured.

## Requirements

- Docker Desktop (Windows/macOS) or Docker Engine + Compose plugin (Linux).
- At least 8 GB RAM recommended for comfortable local development; actual needs depend on workload.
- Free disk space for images, repositories, database and object storage.

## First start

1. Copy `.env.example` to `.env` in this directory.
2. Replace both CHANGE_ME values with long, unique random passwords.
3. From this directory run:

   ```sh
   docker compose config
   docker compose up -d
   docker compose ps
   ```

4. Open Forgejo at http://localhost:3001 and complete its first-run setup if shown.
5. Open MinIO Console at http://localhost:9001 and sign in using the credentials from `.env`.

Do not commit the `.env` file.

## Stop and preserve data

```sh
docker compose down
```

This stops containers but preserves named volumes.

**Do not run** `docker compose down -v` unless you deliberately intend to delete the local database, repositories and object-storage data.

## Important boundaries

- This stack does not yet replace the live RiverSpend database, authentication, production hosting or DNS.
- It does not import, copy or modify any Supabase data.
- It does not deploy or expose services to the public internet.
- Local disk is not a backup. Before storing valuable data, implement and test encrypted off-device backups and restore procedures.
- Before internet exposure, add TLS/reverse proxy, firewall rules, monitoring, update policy, secrets management and a tested recovery plan.
- Forgejo and MinIO initial setup and service health must be verified on the target PC.

## Next milestones

1. Run and verify this stack on the user's PC.
2. Add automated encrypted backups and a restore drill.
3. Add RiverHost/reverse proxy and a controlled app runtime.
4. Add RiverCommander orchestration and CI runners.
5. Design a staged, reversible migration path for RiverSpend apps and data.
