# RC476 — Local Job Runner & Control

A local/offline task registry with idempotent creation (same ID and content returns the existing job), state transition validation, retry for failed/blocked tasks, attempt counting, audit events and lock guard.

Only two built-in handlers exist: `echo` and `validate_nonempty`. No shell, arbitrary code, plugin execution, network, credentials or external side effects are allowed.

```python
from rc476_runner import Runner
r=Runner("./job-state")
r.create("demo-1","echo",{"hello":"world"})
r.run("demo-1")
```

State transitions are explicit; completed/cancelled jobs are terminal. Lock is a simple local guard (not a distributed lock); stale locks require manual review and are never auto-cleared. Audit records are append-only by convention, not immutable. This is a controlled foundation, not a production scheduler.
