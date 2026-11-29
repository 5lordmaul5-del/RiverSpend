# RiverSSAI Android / Termux pathway

This is a preparation path for Android phones using Termux. It is deliberately separate from the Docker path and does not touch production services or the main branch.

## Current status
- The standalone RiverSSAI API currently requires PostgreSQL and an OpenAI-compatible local model endpoint.
- Termux can provide Node.js and PostgreSQL on supported Android devices.
- A local model runtime is **not yet bundled or validated** for this Android pathway. Setup must not claim Nova is fully operational until the model endpoint is available and the acceptance tests pass.
- Model size and RAM/thermal limits vary by phone. Start with a small model only after runtime compatibility is verified.

## One-shot preparation
From the repository root in Termux, run:
```bash
bash infra/river-ai/android/prepare-termux.sh
```
The script installs prerequisites, initializes a local PostgreSQL database, creates a private config file, and reports the remaining model-runtime requirement. It does not download AI model weights, expose network ports, delete data, or launch an unverified model runtime.

## Security
- API binds to loopback only when configured for local use.
- Do not share the generated admin token.
- Do not expose PostgreSQL or the API to the internet.
- Do not use this Android setup with production or customer data.
