import tempfile,unittest
from rc478_recovery import Recovery
class TestRC478(unittest.TestCase):
 def test_checkpoint_and_inspect_interrupted(self):
  with tempfile.TemporaryDirectory() as d:
   r=Recovery(d);r.checkpoint({"task_statuses":{"done":"completed","lost":"running"}})
   x=r.inspect();self.assertEqual(len(x["interrupted"]),1);self.assertFalse(x["automatic_replay"]);self.assertTrue(x["human_review_required"])
 def test_decision_requires_running_and_valid_choice(self):
  with tempfile.TemporaryDirectory() as d:
   r=Recovery(d);r.checkpoint({"task_statuses":{"lost":"running","done":"completed"}})
   with self.assertRaises(ValueError):r.mark_reviewed("lost","execute")
   p=r.mark_reviewed("lost","retry_authorized");self.assertEqual(p["task_statuses"]["lost"],"recovery_retry_authorized")
   with self.assertRaises(ValueError):r.mark_reviewed("done","skip")
if __name__=="__main__":unittest.main()
