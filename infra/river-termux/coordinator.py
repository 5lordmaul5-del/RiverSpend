#!/usr/bin/env python3
"""Riverctl coordination plane: leases, worker registry and bounded retries.
This process coordinates work packets; it never executes task text or shell commands.
"""
import argparse
import json
import os
import pathlib
import time
import uuid

ROOT = pathlib.Path(os.environ.get("RIVERCTL_STATE_DIR", pathlib.Path.home() / "RiverSpendLab" / "state"))
TASKS = ROOT / "tasks.json"
WORKERS = ROOT / "workers.json"
JOURNAL = ROOT / "events.jsonl"
LOCK = ROOT / ".tasks.lock"
MODULES = {"rivercloud", "riverssai", "rivercommander", "riverapi", "market", "rivertermux"}

def read(path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Archivio non leggibile ({path.name}): {exc}")

def write(path, data):
    ROOT.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)
    os.chmod(path, 0o600)

class Lock:
    def __enter__(self):
        ROOT.mkdir(parents=True, exist_ok=True)
        for _ in range(100):
            try:
                LOCK.mkdir(mode=0o700)
                return self
            except FileExistsError:
                time.sleep(0.1)
        raise SystemExit("Coordinator occupato: riprovare.")
    def __exit__(self, *_):
        try:
            LOCK.rmdir()
        except OSError:
            pass

def event(name, task=None, worker=None, detail=""):
    entry = {"at": int(time.time()), "event": name,
             "task_id": task.get("id") if task else None,
             "worker": worker, "detail": detail[:500]}
    fd = os.open(JOURNAL, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(fd, "a", encoding="utf-8") as stream:
        stream.write(json.dumps(entry, ensure_ascii=False, sort_keys=True) + "\n")

def main():
    p = argparse.ArgumentParser(description="Riverctl coordination plane")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("register")
    r.add_argument("--worker", required=True)
    r.add_argument("--module", required=True, choices=sorted(MODULES))
    r.add_argument("--capability", action="append", default=[])
    h = sub.add_parser("heartbeat")
    h.add_argument("--worker", required=True)
    h.add_argument("--lease-seconds", type=int, default=900)
    c = sub.add_parser("claim")
    c.add_argument("--worker", required=True)
    c.add_argument("--module", required=True, choices=sorted(MODULES))
    c.add_argument("--lease-seconds", type=int, default=900)
    d = sub.add_parser("complete")
    d.add_argument("task_id")
    d.add_argument("--worker", required=True)
    d.add_argument("--result", required=True)
    f = sub.add_parser("fail")
    f.add_argument("task_id")
    f.add_argument("--worker", required=True)
    f.add_argument("--reason", required=True)
    q = sub.add_parser("reap")
    q.add_argument("--lease-seconds", type=int, default=900)
    q.add_argument("--max-attempts", type=int, default=3)
    sub.add_parser("status")
    args = p.parse_args()

    with Lock():
        tasks_data = read(TASKS, {"schema": 1, "tasks": []})
        tasks = tasks_data["tasks"]
        workers_data = read(WORKERS, {"schema": 1, "workers": {}})
        workers = workers_data["workers"]
        now = int(time.time())

        if args.cmd == "register":
            if not args.worker.strip() or len(args.worker) > 80:
                raise SystemExit("Nome worker non valido.")
            workers[args.worker] = {"module": args.module, "capabilities": args.capability,
                                    "registered_at": now, "last_seen": now, "state": "online"}
            write(WORKERS, workers_data)
            event("worker.registered", worker=args.worker, detail=args.module)
            print(json.dumps(workers[args.worker], ensure_ascii=False))
        elif args.cmd == "heartbeat":
            worker = workers.get(args.worker)
            if worker is None:
                raise SystemExit("Worker non registrato.")
            if args.lease_seconds < 30 or args.lease_seconds > 86400:
                raise SystemExit("Lease ammessa tra 30 e 86400 secondi.")
            worker.update(last_seen=now, state="online")
            for task in tasks:
                if task.get("status") == "running" and task.get("worker") == args.worker:
                    task["lease_until"] = now + args.lease_seconds
                    task["updated_at"] = now
            write(TASKS, tasks_data)
            write(WORKERS, workers_data)
            event("worker.heartbeat", worker=args.worker)
            print("heartbeat: OK")
        elif args.cmd == "claim":
            if args.lease_seconds < 30 or args.lease_seconds > 86400:
                raise SystemExit("Lease ammessa tra 30 e 86400 secondi.")
            worker = workers.get(args.worker)
            if worker is None or worker["module"] != args.module:
                raise SystemExit("Worker non registrato per questo modulo.")
            worker.update(last_seen=now, state="working")
            candidates = [t for t in tasks if t["status"] == "queued" and t["module"] == args.module]
            if not candidates:
                write(WORKERS, workers_data)
                print("Nessun task disponibile.")
                return
            task = sorted(candidates, key=lambda x: (x.get("priority", 3), x.get("created_at", now)))[0]
            task.update(status="running", worker=args.worker, claimed_at=now,
                        lease_until=now + args.lease_seconds, attempts=task.get("attempts", 0) + 1,
                        updated_at=now)
            write(TASKS, tasks_data)
            write(WORKERS, workers_data)
            event("task.claimed", task=task, worker=args.worker, detail=f"attempt {task['attempts']}")
            print(json.dumps(task, ensure_ascii=False, sort_keys=True))
        elif args.cmd in ("complete", "fail"):
            task = next((t for t in tasks if t["id"] == args.task_id), None)
            if task is None:
                raise SystemExit("Task non trovato.")
            if task.get("status") != "running" or task.get("worker") != args.worker:
                raise SystemExit("Il task non è assegnato a questo worker.")
            if task.get("lease_until", 0) < now:
                raise SystemExit("Lease scaduta: il worker deve richiedere una nuova assegnazione.")
            task.update(status="done" if args.cmd == "complete" else "failed",
                        result=args.result[:4000] if args.cmd == "complete" else "",
                        note=args.reason[:2000] if args.cmd == "fail" else "",
                        updated_at=now, lease_until=None)
            write(TASKS, tasks_data)
            if args.worker in workers:
                workers[args.worker].update(state="online", last_seen=now)
                write(WORKERS, workers_data)
            event("task." + args.cmd, task=task, worker=args.worker)
            print(json.dumps(task, ensure_ascii=False, sort_keys=True))
        elif args.cmd == "reap":
            if args.lease_seconds < 30 or args.max_attempts < 1 or args.max_attempts > 10:
                raise SystemExit("Parametri lease/tentativi non validi.")
            changed = 0
            for task in tasks:
                if task.get("status") == "running" and task.get("lease_until", now + 1) < now:
                    if task.get("attempts", 0) < args.max_attempts:
                        task.update(status="queued", worker=None, lease_until=None, updated_at=now)
                        event("task.lease_expired.requeued", task=task)
                    else:
                        task.update(status="failed", lease_until=None,
                                    note="Lease scaduta: limite tentativi raggiunto.", updated_at=now)
                        event("task.lease_expired.failed", task=task)
                    changed += 1
            if changed:
                write(TASKS, tasks_data)
            for name, worker in workers.items():
                if now - worker.get("last_seen", 0) > args.lease_seconds:
                    worker["state"] = "offline"
            write(WORKERS, workers_data)
            print(f"lease scadute gestite: {changed}")
        elif args.cmd == "status":
            counts = {state: sum(1 for t in tasks if t.get("status") == state)
                      for state in ("queued", "running", "done", "failed")}
            print(json.dumps({"tasks": counts, "workers": workers}, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
