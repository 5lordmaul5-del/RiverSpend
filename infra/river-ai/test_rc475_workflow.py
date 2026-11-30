import tempfile, unittest
from rc475_workflow import run
from rc474_report_store import ReportStore
class TestRC475(unittest.TestCase):
 def payload(self): return {"report_id":"integration-1","title":"Integration","evidence":[{"id":"e1","kind":"fact","claim":"Claim example","source_id":"s1","reference":"local test"}]}
 def test_full_flow_and_persist(self):
  with tempfile.TemporaryDirectory() as d:
   x=run(self.payload(),d)
   self.assertEqual(x["workflow"],"RC475"); self.assertTrue(x["review"]["accepted"])
   self.assertFalse(x["automatic_decision"]); self.assertTrue(x["human_review_required"])
   self.assertEqual(x["store_receipt"]["revision"],1)
   self.assertTrue(ReportStore(d).verify_revision("integration-1",1)["valid"])
 def test_reject_bad_input_and_preserve_review(self):
  x=run({"evidence":[{"kind":"bad","claim":"x"}]},None,"bad")
  self.assertFalse(x["review"]["accepted"]); self.assertEqual(x["status"],"review_required")
if __name__=="__main__": unittest.main()
