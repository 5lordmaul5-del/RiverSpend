# RC-417 Local AI and persistent memory adapter

This increment adds a credential-free local inference adapter (Ollama-compatible HTTP API) and SQLite durable keyword memory.

- Default local endpoint: http://127.0.0.1:11434/api/generate
- Default model: qwen2.5:3b (override RIVERSSAI_MODEL)
- Endpoint override: RIVERSSAI_MODEL_URL
- Memory DB is a caller-selected local file; no cloud sync.
- Memory retrieval is keyword-based, not embeddings/semantic search yet.
- AI prompts are sent only to the configured endpoint. The adapter does not execute model-generated commands or tools.

The adapter is intentionally isolated; runtime integration and end-to-end orchestration are separate follow-up closure steps.
