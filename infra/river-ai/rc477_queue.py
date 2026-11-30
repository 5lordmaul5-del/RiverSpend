"""RC477 dependency-aware queue over RC476 allow-listed jobs."""
import json
from pathlib import Path
from rc476_runner import Runner
class DependencyQueue:
 def __init__(self,root): self.root=Path(root); self.runner=Runner(self.root/"runner"); self.plan=self.root/"plan.json"
 def _save(self,plan): self.plan.parent.mkdir(parents=True,exist_ok=True); self.plan.write_text(json.dumps(plan,indent=2)+"\n",encoding="utf-8")
 def create_plan(self,items):
  ids=[i.get("id") for i in items]
  if len(ids)!=len(set(ids)) or any(not x for x in ids): raise ValueError("duplicate or empty task IDs")
  known=set(ids)
  for i in items:
   deps=i.get("depends_on",[])
   if any(d not in known for d in deps): raise ValueError("unknown dependency")
   if i["id"] in deps: raise ValueError("self dependency")
   if not isinstance(i.get("priority",0),int): raise ValueError("priority must be integer")
  # Cycle detection via DFS
  graph={i["id"]:i.get("depends_on",[]) for i in items}; visiting=set(); done=set()
  def visit(n):
   if n in visiting: raise ValueError("dependency cycle")
   if n in done: return
   visiting.add(n)
   for d in graph[n]: visit(d)
   visiting.remove(n); done.add(n)
  for n in graph: visit(n)
  plan={"tasks":items,"status":"queued"}; self._save(plan); return plan
 def run_plan(self):
  if not self.plan.exists(): raise FileNotFoundError("plan not found")
  plan=json.loads(self.plan.read_text(encoding="utf-8")); tasks={t["id"]:t for t in plan["tasks"]}; statuses={}
  # priority-aware among currently ready nodes; higher priority first, stable by ID
  while len(statuses)<len(tasks):
   ready=[t for t in tasks.values() if t["id"] not in statuses and all(d in statuses for d in t.get("depends_on",[]))]
   if not ready: raise RuntimeError("plan scheduler stalled")
   ready.sort(key=lambda t:(-t.get("priority",0),t["id"]))
   t=ready[0]; jid=t["id"]
   deps=t.get("depends_on",[])
   if any(statuses[d]!="completed" for d in deps):
    statuses[jid]="blocked"; continue
   self.runner.create(jid,t["handler"],t.get("payload"))
   result=self.runner.run(jid); statuses[jid]=result["status"]
  plan["task_statuses"]=statuses; plan["status"]="completed" if all(s=="completed" for s in statuses.values()) else "finished_with_issues"; self._save(plan); return plan
