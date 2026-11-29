# RC-412 local runtime

This runtime is a local integration harness for **synthetic, allowlisted tasks only**.
It is not a hardened sandbox or a production deployment.

## Requirements
- Python 3.11+ on Linux (the supervised child uses Linux resource limits).
- A trusted external issuer that can provide separate user and worker HS256 JWTs with the configured issuer/audience and token-use claims.
- A 32-byte-or-longer HS256 key shared with that issuer. Do not commit it or send it to the repository.

## Configure
Set environment variables in your local shell (never commit them):
- `RIVERSSAI_JWT_KEY_B64`: base64-encoded key bytes, at least 32 bytes after decoding.
- `RIVERSSAI_JWT_ISSUER`
- `RIVERSSAI_JWT_AUDIENCE`
- `RIVERSSAI_WORKER_TOKEN`: optional worker JWT. If absent, API service starts with worker idle.
- `RIVERSSAI_DB`: optional SQLite file path (default `./var/riverssai.sqlite3`).
- `RIVERSSAI_HOST`: optional, loopback only (default `127.0.0.1`).
- `RIVERSSAI_PORT`: optional (default `8765`, or `0` for an ephemeral port).

## Start
From `infra/river-ai`:

```sh
python3 river_ssai_runtime.py
```

The service exposes the local health endpoint and authenticated task API described in
`river_ssai_local_service.py`. Keep it on loopback. Use synthetic payloads only.

## Allowed task capabilities
- `echo`
- `json_validate`
- `metrics_report`

## Stop
Press Ctrl-C. SIGTERM is also handled.

## Limits
This local harness does not implement identity-provider setup, token issuance, secure
secret storage, OS/container/network/filesystem hardening, monitoring, off-host backups,
or production deployment. No real-effect tasks or arbitrary code execution are supported.


## One-command launcher

Use `./start-local.sh` from this folder after configuring the required environment variables. It checks Python version, configuration presence, base64 key format and minimum key length, rejects non-loopback hosts, compiles the runtime modules, and starts the service. It does not create or issue tokens.
