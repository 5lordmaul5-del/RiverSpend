# RiverSSAI Local Runtime — Start Here

This guide is the shortest safe path to a local-only development runtime. It is not a production deployment.

## Prerequisites
- Python 3.11 or newer
- Bash
- Run from this directory on a trusted local machine

## Start
```bash
./run-local.sh
```
The launcher creates a synthetic, local-development JWT identity bundle on first run (`.riverssai-dev.env`, mode 0600), loads it, and starts the runtime. The runtime binds only to loopback (127.0.0.1/localhost). Do not share or commit the generated environment file.

## Health check
In another terminal:
```bash
curl -s http://127.0.0.1:8765/v1/health
```
Expected response:
```json
{"status":"ok"}
```

## Stop
Press Ctrl+C in the runtime terminal.

## Troubleshooting
- **Python version:** use Python 3.11+.
- **Port occupied:** inspect the existing service with the health check before launching another instance.
- **Configuration file:** if `.riverssai-dev.env` is missing, the launcher generates one; never commit it.
- **Model:** the synthetic task runtime can start without a configured model provider; AI/model requests may remain unavailable until a compatible local backend is configured.
- **Scope:** current worker capability allowlist is limited to synthetic `echo`, `json_validate`, and `metrics_report`; this local harness does not execute arbitrary commands or production tasks.

## Verification
```bash
python3 -m unittest test_river_ssai_local_http.py
python3 -m unittest test_rc416_bootstrap.py
```
