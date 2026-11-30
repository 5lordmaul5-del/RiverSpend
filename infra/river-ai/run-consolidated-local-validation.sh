#!/usr/bin/env bash
# Consolidated local release gate. Run from repository root.
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
echo "[1/6] Bootstrap/launcher integration"
python3 -m unittest discover -s infra/river-ai -p test_rc416_run_local_integration.py
echo "[2/6] Runtime process/restart persistence"
python3 -m unittest discover -s infra/river-ai -p test_rc412_restart_persistence.py
echo "[3/6] Local AI and memory integration"
python3 -m unittest discover -s infra/river-ai -p test_rc417_local_ai.py
echo "[4/6] Persistent memory lifecycle batch"
python3 -m unittest discover -s infra/river-ai -p test_memory_lifecycle_batch.py
echo "[5/6] River Brain owner isolation and memory integration"
python3 -m unittest discover -s infra/river-ai -p test_brain_memory_batch.py
echo "[6/6] Local HTTP boundary security batch"
python3 -m unittest discover -s infra/river-ai -p test_local_service_hardening_batch.py
echo "CONSOLIDATED LOCAL RELEASE GATE: PASS"
