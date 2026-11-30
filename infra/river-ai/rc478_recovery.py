"""RC478 conservative checkpoint/recovery inspection for RC477 plans."""
import json,time
from pathlib import Path
class Recovery:
 def __init__(self,root): self.root=Path(root); self.plan=self.root/"plan.json"; self.log=self.root/"recovery.jsonl"
 def _event(self,ev):
  self.root.mkdir(parents=True,exist_ok=True)
  with self.log.open("a",encoding="utf-8") as f:f.write(json.dumps(ev,sort_keys=True)+"\n")
 def checkpoint(self,plan):
  self.root.mkdir(parents=True,exist_ok=True)
  data=dict(plan); data["checkpoint_at"]=time.time(); data["checkpoint_version"]="RC478"
  tmp=self.plan.with_suffix(".tmp"); tmp.write_text(json.dumps(data,indent=2)+"\n",encoding="utf-8"); tmp.replace(self.plan)
  self._event({"event":"checkpoint_saved","time":data["checkpoint_at"]}); return data
 def inspect(self):
  if not self.plan.exists(): raise FileNotFoundError("checkpoint missing")
  plan=json.loads(self.plan.read_text(encoding="utf-8")); statuses=plan.get("task_statuses",{})
  review=[]
  for tid,status in statuses.items():
   if status=="running": review.append({"task_id":tid,"status":"interrupted_suspected","action":"manual_review_required"})
  result={"checkpoint_version":plan.get("checkpoint_version"),"task_statuses":statuses,"interrupted":review,"automatic_replay":False,"human_review_required":bool(review)}
  self._event({"event":"recovery_inspection","interrupted_count":len(review),"automatic_replay":False})
  return result
 def mark_reviewed(self,task_id,decision):
  if decision not in {"retry_authorized","skip","cancel"}: raise ValueError("unsupported review decision")
  plan=json.loads(self.plan.read_text(encoding="utf-8")); statuses=plan.setdefault("task_statuses",{})
  if statuses.get(task_id)!="running": raise ValueError("task is not recorded as running")
  # Review decision is recorded, but replay is deliberately not executed here.
  statuses[task_id]="recovery_"+decision
  plan.setdefault("recovery_decisions",{})[task_id]={"decision":decision,"time":time.time()}
  tmp=self.plan.with_suffix(".tmp");tmp.write_text(json.dumps(plan,indent=2)+"\n",encoding="utf-8");tmp.replace(self.plan)
  self._event({"event":"recovery_decision","task_id":task_id,"decision":decision})
  return plan
