"""RC479 bounded orchestration planner: plan only, never executes."""
import json
from pathlib import Path
class Orchestrator:
 def __init__(self,root): self.root=Path(root); self.out=self.root/"orchestrator-plan.json"
 def plan(self,tasks,checkpoint=None):
  if not isinstance(tasks,list): raise ValueError("tasks must be a list")
  ids=[t.get("id") for t in tasks]
  if any(not i for i in ids) or len(set(ids))!=len(ids): raise ValueError("task IDs must be unique and nonempty")
  known=set(ids); byid={t["id"]:t for t in tasks}
  for t in tasks:
   if t.get("handler") not in {"echo","validate_nonempty"}: raise ValueError("handler outside allow-list")
   deps=t.get("depends_on",[])
   if any(d not in known for d in deps): raise ValueError("dependency unknown")
  graph={t["id"]:t.get("depends_on",[]) for t in tasks};vis=set();done=set()
  def dfs(n):
   if n in vis: raise ValueError("cycle detected")
   if n in done:return
   vis.add(n)
   for d in graph[n]:dfs(d)
   vis.remove(n);done.add(n)
  for n in graph:dfs(n)
  completed=set((checkpoint or {}).get("completed_ids",[]))
  ready=[t for t in tasks if t["id"] not in completed and all(d in completed for d in t.get("depends_on",[]))]
  ready.sort(key=lambda t:(-t.get("priority",0),t["id"]))
  decision={"version":"RC479","tasks_total":len(tasks),"completed_checkpoint_ids":sorted(completed),"ready_ids":[t["id"] for t in ready],"blocked_ids":[t["id"] for t in tasks if t["id"] not in completed and t not in ready],"next_task":ready[0]["id"] if ready else None,"execution_authorized":False,"automatic_execution":False,"human_review_required":True}
  self.root.mkdir(parents=True,exist_ok=True);self.out.write_text(json.dumps(decision,indent=2)+"\n",encoding="utf-8")
  return decision
