# RC468 — River Services Intelligence & ULTRON integration

This increment registers the RSI and ULTRON module names in the metadata-only ecosystem request allowlist.

## Modules
- `intelligence`: source evaluation, synthesis, risk analysis and report drafting from authorized material.
- `operations`: planning, readiness, tabletop scenarios and non-actionable operational assessment.
- `geo_intelligence`: public/authorized geospatial context and environmental/infrastructure assessment; no targeting support.
- `logistics`: supply, continuity, resource and transport resilience.
- `training`: exercises, learning objectives and after-action review.
- `ultron`: supervisory coordination of bounded tasks and module handoffs.

## Guardrails
- Request contract remains metadata-only; no plaintext, attachments, free-form payloads or direct commands.
- Modes remain `read_only` and `suggestion`; execution and consequential actions require separate deterministic authorization.
- Human review is required for consequential decisions.
- This module is not designed for targeting, lethal action, offensive operations, covert surveillance, or autonomous weapon control.
- RSI output is analysis and simulation, not real-world command.

## Status
Registry and offline contract tests only. This does not establish runtime adapters, live intelligence feeds, or operational capability.
