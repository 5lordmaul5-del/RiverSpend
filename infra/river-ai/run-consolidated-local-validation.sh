#!/usr/bin/env bash
# Consolidated local release gate. Run from repository root.
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
echo "[1/5] Bootstrap/launcher integration"
python3 -m unittest discover -s infra/river-ai -p test_rc416_run_local_integration.py
echo "[2/5] Runtime process/restart persistence"
python3 -m unittest discover -s infra/river-ai -p test_rc412_restart_persistence.py
echo "[3/5] Local AI and memory integration"
python3 -m unittest discover -s infra/river-ai -p test_rc417_local_ai.py
echo "[4/5] Persistent memory lifecycle batch"
python3 -m unittest discover -s infra/river-ai -p test_memory_lifecycle_batch.py
echo "[5/5] River Brain owner isolation and memory integration"
python3 -m unittest discover -s infra/river-ai -p test_brain_memory_batch.py
echo "[6/6] Local HTTP boundary security batch"\npython3 -m unittest discover -s infra/river-ai -p test_local_service_hardening_batch.py\necho "CONSOLIDATED LOCAL RELEASE GATE: PASS"
