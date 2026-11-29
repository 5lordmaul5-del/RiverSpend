# Android local SUPREME launch flow (prepared)

The Android controller's `start` action now attempts to start:
1. llama-server if `llama-server` and the configured GGUF file exist;
2. local PostgreSQL if needed;
3. standalone RiverSSAI API;
4. the persistent queue runner.

Both API and queue runner inherit the private Termux configuration. The runner default model alias was aligned with `qwen2.5-1.5b`, matching the starter llama-server alias. Runtime verification on the device remains required.

Controller commands:
- `bash infra/river-ai/android/river-android.sh start`
- `bash infra/river-ai/android/river-android.sh status`
- `bash infra/river-ai/android/river-android.sh check`
- `bash infra/river-ai/android/river-android.sh stop`

The bootstrap does not automatically fetch large GGUF files. Start remains contingent on a compatible model file and llama.cpp package on the phone. Keep this runtime loopback-only.
