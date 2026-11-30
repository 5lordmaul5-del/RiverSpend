"""RC481 execution governance: approval-aware task lifecycle state machine, no execution."""
import json,time
from pathlib import Path
STATES={"draft","planned","ready_for_review","approved","rejected","completed","cancelled"}
TRANS={"draft":{"planned","cancelled"},"planned":{"ready_for_review","cancelled"},"ready_for_review":{"approved","rejected","cancelled"},"approved":{"completed","cancelled"},"rejected":{"planned","cancelled"},"completed":set(),"cancelled":set()}
class Governance:
 def __init__(self,root): self.root=Path(root);self.state=self.root/"governance.json";self.audit=self.root/"governance-audit.jsonl"
 def _log(self,event):self.root.mkdir(parents=True,exist_ok=True);self.audit.open("a",encoding="utf-8").write(json.dumps(event,sort_keys=True)+"\n")
 def create(self,task_id,description):
  if not isinstance(task_id,str) or not task_id.strip() or not isinstance(description,str) or not description.strip():raise ValueError("task ID and description required")
  if self.state.exists():raise ValueError("governance record already exists")
  record={"version":"RC481","task_id":task_id,"description":description,"state":"draft","reviewer":None,"decision":None,"created_at":time.time(),"updated_at":time.time()}
  self._save(record);self._log({"event":"created","task_id":task_id,"state":"draft"});return record
 def _save(self,r):self.root.mkdir(parents=True,exist_ok=True);self.state.write_text(json.dumps(r,indent=2)+"\n",encoding="utf-8")
 def transition(self,state,reviewer=None,decision_note=None):
  if not self.state.exists():raise FileNotFoundError("governance record missing")
  r=json.loads(self.state.read_text(encoding="utf-8"));old=r["state"]
  if state not in TRANS.get(old,set()):raise ValueError("invalid lifecycle transition")
  if state in {"approved","rejected"} and (not isinstance(reviewer,str) or not reviewer.strip()):raise ValueError("reviewer identity required")
  r["state"]=state;r["updated_at"]=time.time()
  if state in {"approved","rejected"}:r["reviewer"]=reviewer;r["decision"]=decision_note or state
  self._save(r);self._log({"event":"transition","task_id":r["task_id"],"from":old,"to":state,"reviewer":reviewer,"decision":decision_note});return r
 def inspect(self):
  if not self.state.exists():raise FileNotFoundError("governance record missing")
  return json.loads(self.state.read_text(encoding="utf-8"))
