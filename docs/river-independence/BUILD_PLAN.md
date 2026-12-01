# River Independence Infrastructure — build plan

## Objective
Reduce RiverSpend/RiverSSAI dependency on hosted GitHub/Vercel/Supabase by building self-hostable replacements and portable adapters. This document is a build specification, not a claim that services are already deployed.

## Components and acceptance gates
1. RiverGit: self-hosted Git service (initial candidate Forgejo), repository mirroring/export, access control, CI runner. Gate: create/clone/push repository and restore from backup in isolated test.
2. RiverBuild: isolated build/test runner with job queue, timeouts, resource caps, artifact storage and logs. Gate: execute a controlled test/build job; reject unapproved commands and verify job isolation.
3. RiverRuntime: container-based app runtime and service supervisor; health checks, restart policy, logs, configuration and rollback snapshots. Gate: start, stop, restart and recover a demo service.
4. RiverDB: PostgreSQL initially, managed by RiverOps, with migrations, backup/restore drills, data encryption and access policy. Gate: fresh install, migration, backup and restore test.
5. RiverStore: object/file storage with checksum verification, access controls and backup/restore. Gate: upload/download, checksum and restore.
6. RiverOps: monitoring, metrics, audit logs, alerts and incident status. Gate: detect simulated outage and show actionable alert.
7. RiverFortress: secret injection (never committed), network boundaries, least privilege, threat review and security tests. Gate: secrets absent from repository/logs; policy blocks unsafe actions.
8. RiverCommander: orchestrate task queue, execution, QA, repair, bounded retries, durable journal and operator approvals. Gate: restart runtime without losing task history and complete a safe end-to-end job.

## Phased implementation
Phase A: portability and local/self-hosted dev environment (compose manifests, service definitions, env example, documentation).
Phase B: RiverGit + runner.
Phase C: RiverRuntime + RiverStore.
Phase D: RiverDB + migrations + backup/restore.
Phase E: RiverOps + RiverFortress.
Phase F: integrate RiverCommander and test end-to-end.
Phase G: disaster-recovery drill and deployment readiness review.

## Constraints
No main branch edits, merges, production deployments, live data, credentials, purchases/spending, or external cutovers without explicit authorization. Use test-only data and isolated environments. Prefer open-source self-hostable components, replaceable adapters and documented export paths.

## Architecture principle
The initial self-hosted stack must be able to run on a single modest machine for development, then scale across nodes without changing application contracts. Avoid calling the stack independent until all acceptance gates and a restore drill are verified.
