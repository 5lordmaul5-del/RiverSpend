#!/usr/bin/env python3
"""Riverctl local task ledger. No shell execution and no network access."""
import argparse
import json
import os
import pathlib
import sys
import time
import uuid

ROOT = pathlib.Path(os.environ.get("RIVERCTL_STATE_DIR", pathlib.Path.home() / "RiverSpendLab" / "state"))
LEDGER = ROOT / "tasks.json"
LOCK = ROOT / ".tasks.lock"
JOURNAL = ROOT / "events.jsonl"
ALLOWED = {"rivercloud", "riverssai", "rivercommander", "riverapi", "market", "rivertermux"}
STATUSES = {"queued", "running", "done", "failed"}

def load():
    if not LEDGER.exists():
        return {"schema": 1, "tasks": []}
    try:
        data = json.loads(LEDGER.read_text(encoding="utf-8"))
        if data.get("schema") != 1 or not isinstance(data.get("tasks"), list):
            raise ValueError("schema non valido")
        return data
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Ledger non leggibile: {exc}")

def record(event, task):
    entry = {"at": int(time.time()), "event": event, "task_id": task["id"],
             "module": task["module"], "status": task["status"], "worker": task.get("worker")}
    fd = os.open(JOURNAL, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(fd, "a", encoding="utf-8") as stream:
        stream.write(json.dumps(entry, ensure_ascii=False, sort_keys=True) + "\\n")

def save(data):
    ROOT.mkdir(parents=True, exist_ok=True)
    tmp = LEDGER.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.chmod(tmp, 0o600)
    os.replace(tmp, LEDGER)
    os.chmod(LEDGER, 0o600)

class Lock:
    def __enter__(self):
        ROOT.mkdir(parents=True, exist_ok=True)
        for _ in range(50):
            try:
                LOCK.mkdir(mode=0o700)
                return self
            except FileExistsError:
                time.sleep(0.1)
        raise SystemExit("Ledger occupato: riprova tra qualche secondo.")
    def __exit__(self, *_):
        try:
            LOCK.rmdir()
        except OSError:
            pass

def emit(task):
    print(json.dumps(task, ensure_ascii=False, sort_keys=True))

def main():
    p = argparse.ArgumentParser(description="Riverctl persistent task ledger")
    sub = p.add_subparsers(dest="action", required=True)
    a = sub.add_parser("add")
    a.add_argument("--module", required=True, choices=sorted(ALLOWED))
    a.add_argument("--title", required=True)
    a.add_argument("--priority", type=int, choices=range(1, 6), default=3)
    a.add_argument("--detail", default="")
    sub.add_parser("list")
    sub.add_parser("events")
    c = sub.add_parser("claim")
    c.add_argument("--worker", required=True)
    c.add_argument("--module", choices=sorted(ALLOWED))
    for action in ("complete", "fail"):
        x = sub.add_parser(action)
        x.add_argument("task_id")
        x.add_argument("--note", default="")
    args = p.parse_args()
    with Lock():
        data = load()
        tasks = data["tasks"]
        if args.action == "add":
            title = args.title.strip()
            if not title or len(title) > 160 or len(args.detail) > 2000:
                raise SystemExit("Titolo obbligatorio (max 160); dettaglio max 2000 caratteri.")
            task = {"id": uuid.uuid4().hex[:12], "module": args.module,
                    "title": title, "detail": args.detail, "priority": args.priority,
                    "status": "queued", "created_at": int(time.time()),
                    "updated_at": int(time.time()), "worker": None, "note": ""}
            tasks.append(task)
            save(data)
            record("task.created", task)
            emit(task)
        elif args.action == "events":
            if JOURNAL.exists():
                for line in JOURNAL.read_text(encoding="utf-8").splitlines():
                    print(line)
        elif args.action == "list":
            for task in sorted(tasks, key=lambda x: (x["status"] != "queued", x["priority"], x["created_at"])):
                emit(task)
        elif args.action == "claim":
            if not args.worker.strip() or len(args.worker) > 80:
                raise SystemExit("Nome worker non valido.")
            candidates = [t for t in tasks if t["status"] == "queued" and (not args.module or t["module"] == args.module)]
            if not candidates:
                print("Nessun task disponibile.")
                return
            task = sorted(candidates, key=lambda x: (x["priority"], x["created_at"]))[0]
            task.update(status="running", worker=args.worker, updated_at=int(time.time()))
            save(data)
            record("task.claimed", task)
            emit(task)
        else:
            task = next((t for t in tasks if t["id"] == args.task_id), None)
            if task is None:
                raise SystemExit("Task non trovato.")
            if task["status"] != "running":
                raise SystemExit("Transizione non consentita: il task deve essere running.")
            task.update(status="done" if args.action == "complete" else "failed",
                        note=args.note[:2000], updated_at=int(time.time()))
            save(data)
            record("task." + args.action, task)
            emit(task)

if __name__ == "__main__":
    main()
