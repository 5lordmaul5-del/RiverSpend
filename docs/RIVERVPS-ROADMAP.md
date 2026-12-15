# RiverVPS — delivery roadmap and acceptance gates

## Gate A — design (current)

- [x] Define product boundary and stages.
- [x] Define control plane, host agent, hypervisor, storage, network, monitoring.
- [x] Define minimum security invariants.
- [x] Define API contract without exposing unimplemented endpoints.
- [ ] Review architecture and approve implementation choices.

## Gate B — software foundation

- [ ] Add RiverVPS module to RiverControl.
- [ ] Implement database migrations for hosts, tenants, instances, jobs, images, quotas, audit events.
- [ ] Enforce RLS and server-only privileged operations.
- [ ] Implement operator authentication with MFA.
- [ ] Implement API validation, idempotency, rate limits, and audit logging.
- [ ] Implement signed host-agent enrollment and mTLS.
- [ ] Implement host-agent command allowlist and job reconciliation.
- [ ] Add automated tests for tenant isolation and authorization.

Gate B is not complete until tests demonstrate that one tenant cannot read or operate another tenant's resources and the host agent cannot be used as an arbitrary remote shell.

## Gate C — private lab

- [ ] Identify an owned physical host; no purchase implied.
- [ ] Verify CPU virtualization extensions, RAM, storage health, and network.
- [ ] Install and harden KVM/QEMU/libvirt.
- [ ] Enroll one host using a one-time enrollment token and mTLS.
- [ ] Provision one disposable test VM from a signed image.
- [ ] Test stop/start/rebuild/delete and quota enforcement.
- [ ] Test host reboot and job reconciliation.
- [ ] Test encrypted off-host backup and restore.
- [ ] Record resource usage and failure behavior.

## Gate D — RiverCloud staging on RiverVPS

- [ ] Deploy RiverCloud to a private test VM.
- [ ] Validate HTTPS, health checks, login, APIs, and static assets.
- [ ] Verify no secrets in browser bundles or logs.
- [ ] Run load and recovery tests.
- [ ] Keep existing hosting and DNS unchanged until owner approves a cutover.

## Gate E — public service readiness

- [ ] Multi-host capacity and failure-domain design.
- [ ] Redundant networking, IPAM, firewall, DDoS protection.
- [ ] Monitoring, on-call, incident and abuse response.
- [ ] Legal, privacy, terms, customer support, billing and tax review.
- [ ] Transparent prices and resource limits.
- [ ] SLA and backup/restore commitments supported by evidence.
- [ ] Owner approval before public launch.

## Current status

Design documents have been added to the development branch. This is a specification milestone only. No server, hypervisor, VM, host agent, provisioning API, customer service, or production deployment has been created or tested yet.
