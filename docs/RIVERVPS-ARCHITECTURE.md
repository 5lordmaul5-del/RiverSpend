# RiverVPS — architecture and MVP boundaries

## Mission

RiverVPS is RiverSpend's own virtual-server service and control plane. It must eventually provision, isolate, monitor, stop, resize, and delete virtual machines on infrastructure controlled by RiverSpend.

RiverVPS is not a VPS provider merely because a dashboard or API exists. A real service also requires physical compute hosts, storage, public networking/IP allocation, datacenter connectivity, operational security, and recovery procedures.

## Product stages

### Stage 0 — design and safe foundation (no purchases)

- Define the control-plane API, tenant model, VM lifecycle, security boundaries, audit trail, and operational runbooks.
- Keep this stage independent of any production provider or hypervisor.
- Do not create real VMs, alter DNS, or expose a public provisioning endpoint.
- Keep RiverCloud on its existing hosting until a replacement is proven.

### Stage 1 — private single-host lab

Target: a physical x86_64 machine with hardware virtualization enabled, adequate RAM/NVMe, reliable power, and a public or securely tunneled management path.

Recommended hypervisor baseline: KVM/QEMU with libvirt on a supported Linux host. Proxmox VE may be evaluated as an operator interface, but the control plane must not assume a paid subscription.

Initial use is internal only: provision a test VM for RiverCloud staging. No public customer signup, no public IP resale, and no payment collection.

### Stage 2 — controlled internal service

- Add authenticated operator console and role-based access.
- Add a host agent with mutually authenticated control-plane communication.
- Add quotas, image catalogue, VM lifecycle jobs, resource accounting, metrics, and audit events.
- Add automated snapshots and tested off-host backups.
- Run isolation, recovery, load, and abuse-resistance tests.

### Stage 3 — public RiverVPS offering

Only after a multi-host design, network/IP arrangements, abuse response, incident process, legal review, service terms, privacy notices, support, backup/restore, monitoring, and sustainable operating costs are approved.

## Logical architecture

1. **RiverVPS Control Plane** — authenticated API, operator UI, policy engine, scheduler, job queue, audit log.
2. **RiverVPS Host Agent** — runs on each owned compute host; accepts only signed, authorized jobs; communicates over outbound mTLS; never exposes libvirt or SSH to the public internet.
3. **Hypervisor** — KVM/QEMU + libvirt; VM isolation, CPU/RAM allocation, lifecycle.
4. **Image Service** — signed, versioned base images; image provenance and checksums.
5. **RiverStorage** — VM disks, snapshots, retention, off-host backup.
6. **RiverNetwork** — private tenant networks, firewall policy, IPAM, routing, DDoS/network-provider integration.
7. **RiverMonitor** — host/VM health, capacity, alerting, usage metering.
8. **Identity and Security** — admin MFA, tenant isolation, secrets vault, key rotation, immutable audit records.

## MVP resource profile

The first target is a single internal test host, not a commercial capacity promise. A host with 8 CPU cores, 32 GB RAM, and mirrored NVMe storage is a more practical lab target than a tiny VPS, because the host itself must run the hypervisor and multiple guests. This is a planning target only, not a purchase request or final sizing.

A single host is a single point of failure. It is not high availability and must not host critical production workloads without a separately approved risk plan.

## Security invariants

- No public unauthenticated VM provisioning.
- No public libvirt, hypervisor web UI, Docker socket, or SSH daemon.
- Admin MFA and least privilege.
- Tenant ownership is enforced server-side for every VM, disk, snapshot, network, and job.
- Host agent uses mTLS and a narrow command allowlist; never accepts arbitrary shell commands from API requests.
- Secrets are stored server-side and never returned to browsers or logs.
- Quotas and idempotency protect against runaway provisioning.
- VM images are versioned, checksummed, scanned, and updated.
- Destructive operations require explicit authorization and audit records.
- Backups are encrypted, off-host, and restore-tested.

## Control-plane lifecycle

`requested -> policy_check -> queued -> provisioning -> running`

Failure path: `provisioning -> failed`, with safe cleanup and a recorded reason. Stop, restart, resize, snapshot, and delete are separate audited operations. Delete requires confirmation and retention-policy checks.

## Initial API contract (design only)

- `GET /api/rivervps/health` — service health; no secrets.
- `GET /api/rivervps/hosts` — operator-only host inventory.
- `GET /api/rivervps/instances` — tenant-scoped VM inventory.
- `POST /api/rivervps/instances` — request VM; policy and quota checks first.
- `POST /api/rivervps/instances/{id}/actions` — allowlisted lifecycle action.
- `GET /api/rivervps/jobs/{id}` — scoped job status.
- `GET /api/rivervps/usage` — tenant-scoped metering.

These endpoints must not be exposed until authentication, authorization, rate limits, audit, idempotency, and host-agent trust are implemented and tested.

## What this project does not claim yet

- No physical host exists or has been enrolled.
- No hypervisor has been installed or tested.
- No virtual machine has been provisioned.
- No public IP block, datacenter contract, or network transit is available.
- No customer-facing VPS product is live.
- No pricing, SLA, or availability guarantee is established.
