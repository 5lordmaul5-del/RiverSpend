import tempfile,unittest
from rc479_orchestrator import Orchestrator
class TestRC479(unittest.TestCase):
 def test_ready_selection(self):
  with tempfile.TemporaryDirectory() as d:
   x=Orchestrator(d).plan([{"id":"a","handler":"echo","priority":1},{"id":"b","handler":"echo","depends_on":["a"],"priority":10},{"id":"c","handler":"echo","priority":3}])
   self.assertEqual(x["ready_ids"],["c","a"]);self.assertEqual(x["next_task"],"c");self.assertFalse(x["execution_authorized"])
 def test_checkpoint_and_reject_cycle_handler(self):
  with tempfile.TemporaryDirectory() as d:
   o=Orchestrator(d);x=o.plan([{"id":"a","handler":"echo"},{"id":"b","handler":"echo","depends_on":["a"]}],{"completed_ids":["a"]})
   self.assertEqual(x["ready_ids"],["b"])
   with self.assertRaises(ValueError):o.plan([{"id":"a","handler":"shell"},{"id":"b","handler":"echo"}])
   with self.assertRaises(ValueError):o.plan([{"id":"a","handler":"echo","depends_on":["b"]},{"id":"b","handler":"echo","depends_on":["a"]}])
if __name__=="__main__":unittest.main()
