import tempfile, unittest, json
from pathlib import Path
from rc474_report_store import ReportStore
class TestRC474(unittest.TestCase):
 def test_save_revision_and_verify(self):
  with tempfile.TemporaryDirectory() as d:
   s=ReportStore(d); one=s.save({"status":"review_required","automatic_decision":False},"r1")
   two=s.save({"evidence":[{"claim":"x"}]},"r1")
   self.assertEqual(one["revision"],1); self.assertEqual(two["revision"],2)
   self.assertTrue(s.verify_revision("r1",1)["valid"]); self.assertEqual(len(s.history("r1")),2)
   self.assertTrue(s.verify_audit()["valid"])
 def test_tampering_snapshot_detected(self):
  with tempfile.TemporaryDirectory() as d:
   s=ReportStore(d); s.save({"a":1},"r")
   p=Path(d)/"reports"/"r"/"rev-000001.json"; x=json.loads(p.read_text()); x["report"]["a"]=2; p.write_text(json.dumps(x))
   self.assertFalse(s.verify_revision("r",1)["valid"])
 def test_tampering_audit_detected(self):
  with tempfile.TemporaryDirectory() as d:
   s=ReportStore(d); s.save({"a":1},"r")
   p=Path(d)/"audit.jsonl"; x=json.loads(p.read_text()); x["event"]["action"]="changed"; p.write_text(json.dumps(x)+"\n")
   self.assertFalse(s.verify_audit()["valid"])
 def test_export(self):
  with tempfile.TemporaryDirectory() as d:
   s=ReportStore(d); s.save({"a":1},"r"); out=Path(d)/"out.json"
   self.assertEqual(s.export("r",out),1); self.assertTrue(out.exists())
if __name__=="__main__": unittest.main()
