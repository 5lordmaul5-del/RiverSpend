# RiverSSAI Android plan (Termux)

## Goal
Provide a phone-friendly setup with as few manual steps as possible. Android/Termux is not Docker Desktop: the existing Compose deployment (PostgreSQL + Ollama + Node) is a Linux-host deployment and must not be advertised as running on Android.

## Current compatibility
- Node.js and Git are available in Termux packages.
- The existing standalone API depends on PostgreSQL and an Ollama-compatible local endpoint.
- Android support for a model runner, model size, storage and device thermals must be verified on the target phone before selecting a model.
- The existing API/Compose setup is not yet an Android-ready install package. Do not run the PC acceptance gate on Android.

## Intended single-step setup
The Android package should eventually provide:
1. One bootstrap script (package installation, repo checkout/update and environment generation).
2. One start/stop/status command.
3. An Android-compatible local inference backend and small model recommendation selected only after checking device capability.
4. File-backed or embedded durable memory for Android, avoiding mandatory PostgreSQL.
5. Local-only bind address, authenticated API, bounded requests and clear logs.
6. One verification command with honest pass/fail output.
7. Export and restore for memory/config; never wipe user data during update.

## Safety / limitations
- Do not expose the API publicly or bind it to 0.0.0.0 by default.
- Do not download a large model automatically without confirming storage and RAM suitability.
- Do not claim a local model is installed or tests passed unless verified on the device.
- Keep the Linux Docker acceptance gate separate from Android validation.

This document is an implementation checklist, not proof of Android runtime compatibility.
