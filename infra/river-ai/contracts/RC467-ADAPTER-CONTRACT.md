# RC467 — Ecosystem adapter contract

The JSON Schema in this folder is the first machine-readable boundary for River AI adapters.

## Rules
- Requests carry module/action/request_id, explicit consent and a limited mode.
- Modes currently allowed: read_only and suggestion. Side-effect modes are deliberately absent.
- No chat plaintext, message bodies, file contents, secrets or credentials are accepted in this metadata envelope.
- Signals adapters must never bypass ENIGMA client-side encryption, decrypt user content for model ingestion, or infer consent from authentication alone.
- Shop adapters should expose only bounded public catalogue metadata in read-only mode; seller, buyer, payment and order records require their own authorization and purpose checks.
- request_id is for traceability; logs must avoid sensitive payloads.
- This contract is a gate, not a live integration. Adapter/runtime and device acceptance remain pending.

## Offline verification
Run: `python -m unittest infra/river-ai/test_rc467_ecosystem_contract.py`

This check validates the contract structure and guardrails without network, database, encryption-key or real-user access.
