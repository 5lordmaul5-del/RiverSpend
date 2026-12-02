# RiverTermux — command center for Android

RiverTermux is a **local development and diagnostics workspace** for RiverSpend. It is designed for Termux on Android and does not pretend that an Android phone is a production server.

## Safety model

- Nothing runs until the owner opens Termux and explicitly starts a script.
- Bootstrap installs only the listed Termux packages and creates a separate workspace at `$HOME/RiverSpendLab`.
- It does not deploy, merge, change GitHub settings, touch production data, create cloud resources, or read/print secret values.
- It does not install Docker: Docker Engine is not a supported native Termux service. RiverCloud containers must be built/tested on a suitable Linux host or CI runner.
- Existing `~/RiverSpendSite` and other project folders are left untouched.
- The Git clone is placed in a new `$HOME/RiverSpendLab/RiverSpend` directory. If that path already exists, the script stops rather than overwriting it.

## Install on the Android phone

1. Install Termux from a trusted source (prefer the official F-Droid or Termux GitHub release; do not mix APK sources).
2. Open Termux and run:

```sh
pkg install -y git
git clone --branch feat/river-termux-command-center-2026-12-02 https://github.com/5lordmaul5-del/RiverSpend.git "$HOME/river-termux-source"
cd "$HOME/river-termux-source/infra/river-termux"
bash bootstrap.sh
```

The bootstrap asks before installing packages and creates the workspace. It does not start a server.

## Daily commands

```sh
cd "$HOME/RiverSpendLab"
./bin/river-doctor
./bin/river-status
```

- `river-doctor`: read-only checks for Termux, storage, Git, Node, Python and workspace.
- `river-status`: read-only local status; does not print environment variables or Git remote URLs.

To work on the cloned repository:

```sh
cd "$HOME/RiverSpendLab/RiverSpend"
git status --short --branch
```

Git operations remain manual and visible. Do not paste API keys or passwords into chat, shell history, issue reports or commits.

## Limits

This is the first safe Termux foundation, not the finished self-hosted RiverCloud stack. A phone is a portable control/development terminal, not the production host. Next gates are local test execution, an isolated Linux runner, RiverGit/RiverBuild, and verified backup/restore. No live cutover is implied.
