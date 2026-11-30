# RC478 — Checkpoint & Conservative Recovery

RC478 persists checkpoints and inspects plan status for potentially interrupted jobs. Jobs recorded as running are surfaced as interrupted-suspected and require human review. Decisions can be recorded (retry authorized, skip, cancel), but this module does not automatically replay tasks.

This conservative behavior prevents unsafe duplication when a task may have produced an external side effect. Offline; no shell, network or credentials.
