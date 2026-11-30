import unittest
from rc471_evidence_pipeline import run_pipeline
class RC471Tests(unittest.TestCase):
 def test_report_metadata_and_handoff(self):
  r=run_pipeline({"report_id":"test-1","title":"Test report","evidence":[{"claim":"demo","kind":"unknown"}]})
  self.assertEqual(r["pipeline"],"RC471");self.assertEqual(r["report_id"],"test-1")
  self.assertEqual(r["status"],"review_required");self.assertFalse(r["handoff"]["automatic_decision"])
 def test_list_input_supported(self):
  r=run_pipeline([{"claim":"demo","kind":"fact"}])
  self.assertEqual(r["summary"]["total"],1)
 def test_rejects_bad_shapes(self):
  for x in [None,"text",{},{"evidence":"wrong"}]:
   with self.assertRaises(ValueError):run_pipeline(x)
 def test_preserves_conflict_reporting(self):
  r=run_pipeline({"evidence":[{"claim":"a","topic":"x","position":"a"},{"claim":"b","topic":"x","position":"b"}]})
  self.assertEqual(r["summary"]["conflicts"],1)
if __name__=="__main__":unittest.main()
