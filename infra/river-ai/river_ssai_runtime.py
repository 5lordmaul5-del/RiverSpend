"""Single-command local RiverSSAI runtime assembly (synthetic allowlisted tasks only).

Local development bootstrap supplies short-lived synthetic HS256 identities. This
runtime is loopback-only and does not implement production or real-effect tasks.
"""
from __future__ import annotations

import base64
import os
import signal
import threading
import time
from pathlib import Path

from rc181_payload_ledger import PayloadPersistentTaskLedger
from rc181_authenticated_intake import AuthenticatedTaskIntake
from rc183_integrated_worker import WorkerCore
from rc161_worker_executor import RC161SupervisorExecutor
from river_ssai_jwt import HS256JWTVerifier
from river_ssai_local_service import create_server
from river_ssai_local_ai import LocalModel
from river_memory_owner import RiverMemory
from river_brain_memory import RiverBrain

ALLOWED = frozenset({"echo", "json_validate", "metrics_report"})


class LocalNoCostPolicy:
    """Local test policy; no money, external effects, or arbitrary capabilities."""
    def __call__(self, subject, capability, summary, payload):
        return capability in ALLOWED and type(summary) is str and len(summary) <= 500

    def authorize(self, capability, owner, **_kwargs):
        if capability not in ALLOWED:
            return None
        return {"capability": capability, "owner": owner}

    def finish(self, _authorization, success):
        return success is True

    def refund(self, _authorization):
        return True


def required_env(name):
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"Required environment variable missing: {name}")
    return value


def main():
    key = base64.b64decode(required_env("RIVERSSAI_JWT_KEY_B64"), validate=True)
    if len(key) < 32:
        raise RuntimeError("JWT key must decode to at least 32 bytes")
    issuer = required_env("RIVERSSAI_JWT_ISSUER")
    audience = required_env("RIVERSSAI_JWT_AUDIENCE")
    db_path = Path(os.environ.get("RIVERSSAI_DB", "./var/riverssai.sqlite3")).resolve()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    host = os.environ.get("RIVERSSAI_HOST", "127.0.0.1")
    port = int(os.environ.get("RIVERSSAI_PORT", "8765"))
    if host not in {"127.0.0.1", "localhost"} or not 0 <= port <= 65535:
        raise RuntimeError("Runtime is restricted to loopback and a valid port")

    verifier = HS256JWTVerifier(key, issuer, audience, max_lifetime=3600)
    ledger = PayloadPersistentTaskLedger(str(db_path), queue_limit=100, lease_seconds=60)
    policy = LocalNoCostPolicy()
    intake = AuthenticatedTaskIntake(ledger, verifier.verify_user, policy)
    executor = RC161SupervisorExecutor()
    worker = WorkerCore(ledger, str(db_path), verifier.verify_worker, policy, executor, max_attempts=3)
    memory_path = Path(os.environ.get('RIVERSSAI_MEMORY_DB', str(db_path.with_suffix('.memory.sqlite3')))).resolve()
    memory = RiverMemory(str(memory_path))
    model = LocalModel(timeout=float(os.environ.get('RIVERSSAI_MODEL_TIMEOUT', '60')))
    class OwnerScopedLocalAI:
        def __init__(self, model, memory):
            self.model, self.memory = model, memory
        def ask(self, owner, question, system=None):
            brain = RiverBrain(self.model, self.memory, system_prompt=system)
            return brain.ask(owner, question)
    local_ai = OwnerScopedLocalAI(model, memory)
    server = create_server(intake, worker, verifier.verify_user, host=host, port=port,
                           max_workers=8, request_timeout=60.0, local_ai=local_ai, memory=memory)

    stop = threading.Event()

    def worker_loop():
        worker_token = os.environ.get("RIVERSSAI_WORKER_TOKEN", "")
        if not worker_token:
            print("Worker idle: set RIVERSSAI_WORKER_TOKEN (externally issued) to enable processing.")
            return
        while not stop.is_set():
            try:
                worker.run_once(worker_token)
            except Exception as exc:
                # Avoid exposing tokens or payloads; make failures diagnosable.
                print(f"RiverSSAI local worker iteration failed: {type(exc).__name__}", flush=True)
            stop.wait(0.25)

    thread = threading.Thread(target=worker_loop, name="RiverSSAI-local-worker", daemon=True)
    thread.start()

    def shutdown(_signum=None, _frame=None):
        if stop.is_set():
            return
        stop.set()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)
    print(f"RiverSSAI local loopback runtime listening at http://{host}:{server.server_address[1]}")
    print(f"Persistent synthetic-task database: {db_path}")
    print(f"Persistent AI memory database: {memory_path}")
    print(f"Local model: {model.model} at {model.base_url}")
    try:
        server.serve_forever(poll_interval=0.25)
    finally:
        stop.set()
        server.server_close()
        thread.join(timeout=2.0)


if __name__ == "__main__":
    main()
