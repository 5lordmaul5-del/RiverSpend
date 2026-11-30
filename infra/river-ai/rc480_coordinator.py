"""RC480 integration coordinator: combines queue, planner and recovery as a safe dry-run."""
import json
from pathlib import Path
from rc479_orchestrator import Orchestrator
VERSION="RC480"
HANDLERS={"echo","validate_nonempty"}
class Coordinator:
 def __init__(self,root): self.root=Path(root); self.out=self.root/"integration-report.json"
 def coordinate(self,tasks,checkpoint=None):
  if not isinstance(tasks,list): raise ValueError("tasks must be a list")
  ids=[t.get("id") if isinstance(t,dict) else None for t in tasks]
  if any(not isinstance(i,str) or not i.strip() for i in ids) or len(ids)!=len(set(ids)): raise ValueError("task IDs must be unique nonempty strings")
  for t in tasks:
   if t.get("handler") not in HANDLERS: raise ValueError("handler outside allow-list")
   if not isinstance(t.get("depends_on",[]),list): raise ValueError("depends_on must be a list")
   if not isinstance(t.get("priority",0),int): raise ValueError("priority must be integer")
  plan=Orchestrator(self.root/"planner").plan(tasks,checkpoint)
  completed=set(plan["completed_checkpoint_ids"])
  report={"version":VERSION,"tasks_total":len(tasks),"completed_ids":sorted(completed),"ready_ids":plan["ready_ids"],"blocked_ids":plan["blocked_ids"],"next_task":plan["next_task"],"dependency_validation":"passed","handler_allowlist_validation":"passed","checkpoint_used":bool(checkpoint),"dispatch":False,"execution_authorized":False,"automatic_execution":False,"human_review_required":True,"safety_note":"Coordination and planning only; no jobs are dispatched or executed."}
  self.root.mkdir(parents=True,exist_ok=True);self.out.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
  return report
