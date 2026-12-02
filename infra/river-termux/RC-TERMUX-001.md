# RiverTermux — first implementation gate

## Delivered in this increment
- Android/Termux-specific bootstrap with explicit confirmation.
- Separate workspace; refuses to overwrite an existing workspace.
- Installs Git, Node.js LTS, Python, OpenSSH, tmux, jq, curl and rsync.
- Clones RiverSpend into a new workspace path without touching existing folders.
- Read-only doctor and status commands.
- No Docker assumption, deployment, cloud provisioning, credential handling or production mutation.

## Not yet verified
- Execution on the owner's physical Android device.
- Package availability for the exact Termux repository/channel on that device.
- Available storage and Android background-process restrictions.
- Runtime tests of the RiverSpend application inside Termux.

## Acceptance checks
1. `bash -n` succeeds for all scripts.
2. Running bootstrap outside Termux exits before changes.
3. Existing workspace causes a safe stop before package installation.
4. Doctor/status never print environment values or Git remote URLs.
5. The clone is isolated under `~/RiverSpendLab`.

This gate is a local development/control terminal, not a production server or a claim of independent hosting.
