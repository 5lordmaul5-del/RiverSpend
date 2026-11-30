# RiverSSAI consolidated Android/Termux smoke test

This is a user-run validation checklist; CI cannot prove the device's actual local model is installed or healthy.

## 1. Prepare
- Confirm Termux has Python 3.11+ and the local model server (Ollama or llama.cpp) installed and running.
- Run the read-only preflight: `bash infra/river-ai/termux-preflight.sh`.
- Check that the selected model is already available locally. No automatic model download is performed.

## 2. Start
From the repository root:
```bash
bash start-nova.sh
```
The launcher refreshes local synthetic identity/config, checks model endpoint and model, runs Nova Doctor and starts the runtime. Do not copy or share the generated env file.

## 3. Health check
In a second Termux session:
```bash
curl -s http://127.0.0.1:8765/v1/health
```
Expected: successful local health response. If the endpoint or port differs, use the local configuration.

## 4. Inference and persistence
- Use the existing local CLI/client documented in the repository to send a harmless test prompt.
- Save a non-sensitive test memory, restart the runtime, and verify recall after restart.
- Do not use real personal data for this smoke test.

## 5. Stop and report
- Stop the runtime with Ctrl-C in its foreground session.
- Record only pass/fail, error type, and sanitized diagnostics. Never record tokens, key material, env contents, or real personal data.

## Important
This procedure has not yet been executed on the user's device. A checklist is not proof of runtime success.
