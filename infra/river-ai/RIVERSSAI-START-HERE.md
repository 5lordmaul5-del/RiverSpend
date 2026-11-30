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

## Local model (AI inference)

The runtime bootstrap defaults to a llama.cpp-compatible endpoint at `http://127.0.0.1:8081` and model label `qwen2.5:3b`. This does **not** install or download a model. Start a local `llama-server` separately and load a GGUF model appropriate for your device; configure the matching model label and endpoint in `.riverssai-dev.env` if needed. Keep the model server bound to localhost. Without a running model server, health and synthetic tasks may work while AI inference returns unavailable.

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

## AI endpoint verification

After the runtime and local model server are running, use the authenticated `/v1/ai/ask` route with the local user token from `.riverssai-dev.env`. Do not share that token. API details are implemented in `river_ssai_local_service.py`.

## Verification
```bash
python3 -m unittest test_river_ssai_local_http.py
python3 -m unittest test_rc416_bootstrap.py
```
