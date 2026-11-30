#!/usr/bin/env python3
"""RC476 local allow-listed job runner; offline, no shell or network execution."""
import hashlib, json, os, tempfile, time
from pathlib import Path
VERSION="RC476"
STATES={"queued","running","completed","failed","cancelled","blocked"}
TRANSITIONS={"queued":{"running","cancelled","blocked"},"running":{"completed","failed","cancelled"},"failed":{"queued"},"blocked":{"queued"},"completed":set(),"cancelled":set()}
HANDLERS={"echo","validate_nonempty"}
def _canonical(obj): return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=False)
def _atomic(path,data):
 path.parent.mkdir(parents=True,exist_ok=True)
 fd,tmp=tempfile.mkstemp(prefix=".rc476-",dir=str(path.parent))
 try:
  with os.fdopen(fd,"w",encoding="utf-8") as f: f.write(data); f.flush(); os.fsync(f.fileno())
  os.replace(tmp,path)
 finally:
  if os.path.exists(tmp): os.unlink(tmp)
def _handler(name,payload):
 if name=="echo": return {"echo":payload}
 if name=="validate_nonempty":
  if payload is None or payload=="" or payload=={} or payload==[]: raise ValueError("payload must be non-empty")
  return {"valid":True}
 raise ValueError("handler is not allow-listed")
class Runner:
 def __init__(self,root):
  self.root=Path(root); self.jobs=self.root/"jobs"; self.events=self.root/"events.jsonl"; self.lock=self.root/"runner.lock"
 def _event(self,event):
  self.root.mkdir(parents=True,exist_ok=True)
  with open(self.events,"a",encoding="utf-8") as f: f.write(_canonical(event)+"\n")
 def _load(self,jid):
  p=self.jobs/(jid+".json")
  if not p.exists(): raise KeyError(jid)
  return json.loads(p.read_text(encoding="utf-8"))
 def _save(self,j):
  _atomic(self.jobs/(j["id"]+".json"),_canonical(j)+"\n")
 def create(self,jid,handler,payload):
  if not jid or any(c not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_." for c in jid): raise ValueError("invalid job id")
  if handler not in HANDLERS: raise ValueError("handler is not allow-listed")
  p=self.jobs/(jid+".json")
  if p.exists():
   old=self._load(jid)
   if old["payload_hash"]==hashlib.sha256(_canonical(payload).encode()).hexdigest() and old["handler"]==handler: return old
   raise ValueError("job id already exists with different content")
  j={"version":VERSION,"id":jid,"handler":handler,"payload":payload,"payload_hash":hashlib.sha256(_canonical(payload).encode()).hexdigest(),"status":"queued","attempts":0,"result":None,"error":None,"created_at":time.time(),"updated_at":time.time()}
  self._save(j); self._event({"job_id":jid,"event":"created","status":"queued","payload_hash":j["payload_hash"]}); return j
 def transition(self,j,status):
  if status not in TRANSITIONS.get(j["status"],set()): raise ValueError("invalid state transition")
  previous=j["status"]; j["status"]=status; j["updated_at"]=time.time(); self._save(j); self._event({"job_id":j["id"],"event":"state_transition","from":previous,"to":status})
  return j
 def run(self,jid):
  if self.lock.exists(): raise RuntimeError("runner lock exists; possible concurrent or interrupted run")
  self.root.mkdir(parents=True,exist_ok=True)
  _atomic(self.lock,_canonical({"pid":os.getpid(),"time":time.time()})+"\n")
  try:
   j=self._load(jid)
   if j["status"]!="queued": raise ValueError("only queued jobs may run; retry failed jobs explicitly")
   self.transition(j,"running"); j["attempts"]+=1; self._save(j)
   try: result=_handler(j["handler"],j["payload"]); j["result"]=result; j["error"]=None; self.transition(j,"completed")
   except Exception as e: j["error"]=str(e); self.transition(j,"failed")
   self._save(j); return j
  finally:
   self.lock.unlink(missing_ok=True)
 def retry(self,jid):
  j=self._load(jid)
  if j["status"] not in {"failed","blocked"}: raise ValueError("retry only failed or blocked jobs")
  self.transition(j,"queued"); j["error"]=None; j["result"]=None; self._save(j); return j
 def get(self,jid): return self._load(jid)
 def audit(self):
  if not self.events.exists(): return []
  return [json.loads(x) for x in self.events.read_text(encoding="utf-8").splitlines() if x.strip()]
