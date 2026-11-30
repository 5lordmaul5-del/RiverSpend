#!/usr/bin/env python3
"""RC474 local report store with revision snapshots and tamper-evident audit chain."""
import hashlib, json, os, tempfile
from pathlib import Path
VERSION="RC474"
def canonical(obj): return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=False)
def digest(data): return hashlib.sha256(data.encode("utf-8")).hexdigest()
class ReportStore:
    def __init__(self,root):
        self.root=Path(root); self.reports=self.root/"reports"; self.audit=self.root/"audit.jsonl"
        self.reports.mkdir(parents=True,exist_ok=True)
    def _append_event(self,event):
        prev="0"*64
        if self.audit.exists():
            lines=self.audit.read_text(encoding="utf-8").splitlines()
            if lines: prev=json.loads(lines[-1])["event_hash"]
        payload={"previous_hash":prev,"event":event}
        payload["event_hash"]=digest(canonical(payload))
        with self.audit.open("a",encoding="utf-8") as f: f.write(canonical(payload)+"\n")
    def save(self,report,report_id=None):
        if not isinstance(report,dict): raise ValueError("report must be an object")
        report_id=report_id or report.get("report_id")
        if not isinstance(report_id,str) or not report_id.strip() or any(c in report_id for c in "/\\"): raise ValueError("invalid report_id")
        folder=self.reports/report_id; folder.mkdir(parents=True,exist_ok=True)
        revisions=sorted(folder.glob("rev-*.json"))
        rev=len(revisions)+1
        snap={"report_id":report_id,"revision":rev,"saved_at_utc":__import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),"report":report}
        fp=digest(canonical(snap))
        snap["fingerprint_sha256"]=fp
        target=folder/f"rev-{rev:06d}.json"
        tmp=target.with_suffix(".tmp")
        tmp.write_text(json.dumps(snap,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        os.replace(tmp,target)
        self._append_event({"action":"save","report_id":report_id,"revision":rev,"fingerprint_sha256":fp})
        return snap
    def history(self,report_id):
        folder=self.reports/report_id
        return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(folder.glob("rev-*.json"))] if folder.exists() else []
    def verify_revision(self,report_id,revision):
        path=self.reports/report_id/f"rev-{revision:06d}.json"
        if not path.exists(): return {"exists":False,"valid":False}
        snap=json.loads(path.read_text(encoding="utf-8")); expected=snap.get("fingerprint_sha256")
        base={k:v for k,v in snap.items() if k!="fingerprint_sha256"}
        return {"exists":True,"valid":expected==digest(canonical(base)),"fingerprint_sha256":expected}
    def verify_audit(self):
        if not self.audit.exists(): return {"valid":True,"events":0}
        prev="0"*64; count=0
        for line in self.audit.read_text(encoding="utf-8").splitlines():
            entry=json.loads(line); h=entry.get("event_hash"); base={k:v for k,v in entry.items() if k!="event_hash"}
            if entry.get("previous_hash")!=prev or h!=digest(canonical(base)): return {"valid":False,"events":count,"failed_at":count+1}
            prev=h; count+=1
        return {"valid":True,"events":count}
    def export(self,report_id,destination):
        history=self.history(report_id)
        if not history: raise FileNotFoundError(report_id)
        Path(destination).write_text(json.dumps(history,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        return len(history)
def main():
    import argparse
    p=argparse.ArgumentParser(description="RC474 local offline report store")
    sub=p.add_subparsers(dest="cmd",required=True)
    s=sub.add_parser("save"); s.add_argument("root"); s.add_argument("input"); s.add_argument("--id")
    v=sub.add_parser("verify"); v.add_argument("root"); v.add_argument("id"); v.add_argument("revision",type=int)
    a=sub.add_parser("audit"); a.add_argument("root")
    h=sub.add_parser("history"); h.add_argument("root"); h.add_argument("id")
    e=sub.add_parser("export"); e.add_argument("root"); e.add_argument("id"); e.add_argument("destination")
    args=p.parse_args(); store=ReportStore(args.root)
    if args.cmd=="save": print(json.dumps(store.save(json.loads(Path(args.input).read_text(encoding="utf-8")),args.id),indent=2,ensure_ascii=False))
    elif args.cmd=="verify": print(json.dumps(store.verify_revision(args.id,args.revision),indent=2))
    elif args.cmd=="audit": print(json.dumps(store.verify_audit(),indent=2))
    elif args.cmd=="history": print(json.dumps(store.history(args.id),indent=2,ensure_ascii=False))
    elif args.cmd=="export": print("exported revisions:",store.export(args.id,args.destination))
if __name__=="__main__": main()
