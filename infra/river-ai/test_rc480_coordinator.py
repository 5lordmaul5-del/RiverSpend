import tempfile,unittest
from rc480_coordinator import Coordinator
class TestRC480(unittest.TestCase):
 def test_coordination_is_dry_run(self):
  with tempfile.TemporaryDirectory() as d:
   r=Coordinator(d).coordinate([{"id":"a","handler":"echo","priority":2},{"id":"b","handler":"echo","depends_on":["a"]},{"id":"c","handler":"echo","priority":3}])
   self.assertEqual(r["ready_ids"],["c","a"]);self.assertEqual(r["blocked_ids"],["b"])
   self.assertFalse(r["dispatch"]);self.assertFalse(r["automatic_execution"]);self.assertTrue(r["human_review_required"])
 def test_checkpoint_and_validation(self):
  with tempfile.TemporaryDirectory() as d:
   r=Coordinator(d).coordinate([{"id":"a","handler":"echo"},{"id":"b","handler":"echo","depends_on":["a"]}],{"completed_ids":["a"]})
   self.assertEqual(r["ready_ids"],["b"])
   with self.assertRaises(ValueError):Coordinator(d).coordinate([{"id":"a","handler":"shell"}])
   with self.assertRaises(ValueError):Coordinator(d).coordinate([{"id":"a","handler":"echo","depends_on":["z"]}])
   with self.assertRaises(ValueError):Coordinator(d).coordinate([{"id":"a","handler":"echo","depends_on":["b"]},{"id":"b","handler":"echo","depends_on":["a"]}])
if __name__=="__main__":unittest.main()
