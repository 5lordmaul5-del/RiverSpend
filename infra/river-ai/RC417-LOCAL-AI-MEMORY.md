# RC-417 Local AI and persistent memory adapter

This increment adds a credential-free local inference adapter (Ollama-compatible HTTP API) and SQLite durable keyword memory.

- Default local endpoint: http://127.0.0.1:11434/api/generate
- Default model: qwen2.5:3b (override RIVERSSAI_MODEL)
- Endpoint override: RIVERSSAI_MODEL_URL
- Memory DB is a caller-selected local file; no cloud sync.
- Memory retrieval is keyword-based, not embeddings/semantic search yet.
- AI prompts are sent only to the configured endpoint. The adapter does not execute model-generated commands or tools.

Runtime integration:
- Runtime creates the adapter and file-backed memory on startup.
- Authenticated POST /v1/ai/ask invokes local inference with retrieved memory context.
- Authenticated POST /v1/ai/memory stores durable memory.
- CLI: river_ssai_client.py ask "question" and river_ssai_client.py remember "content" --tags project.
- Ollama must be running locally; no cloud API is required.
- This AI endpoint is inference and recall, not yet an autonomous tool orchestrator.
