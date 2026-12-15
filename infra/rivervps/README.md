# RiverVPS implementation workspace

This directory is reserved for RiverVPS host-agent, deployment, image, and infrastructure code.

Current state: design-only. Do not run provisioning commands from this directory. No hypervisor connection, host enrollment, VM creation, or public endpoint is implemented.

Implementation order:
1. Control-plane data model and authorization tests.
2. Host-agent protocol, enrollment, and mTLS.
3. KVM/libvirt adapter behind a strict allowlist.
4. Private lab provisioning and recovery tests.
5. RiverCloud staging deployment.
