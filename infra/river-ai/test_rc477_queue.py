import tempfile,unittest
from rc477_queue import DependencyQueue
class TestRC477(unittest.TestCase):
 def test_order_dependencies_and_priority(self):
  with tempfile.TemporaryDirectory() as d:
   q=DependencyQueue(d); q.create_plan([{"id":"a","handler":"echo","payload":1},{"id":"b","handler":"echo","payload":2,"depends_on":["a"]},{"id":"c","handler":"echo","payload":3,"priority":4}])
   p=q.run_plan(); self.assertEqual(p["task_statuses"],{"a":"completed","c":"completed","b":"completed"})
 def test_cycle_and_unknown(self):
  with tempfile.TemporaryDirectory() as d:
   q=DependencyQueue(d)
   with self.assertRaises(ValueError): q.create_plan([{"id":"a","handler":"echo","depends_on":["b"]},{"id":"b","handler":"echo","depends_on":["a"]}])
   with self.assertRaises(ValueError): q.create_plan([{"id":"a","handler":"echo","depends_on":["z"]}])
 def test_failure_blocks_descendants(self):
  with tempfile.TemporaryDirectory() as d:
   q=DependencyQueue(d); q.create_plan([{"id":"bad","handler":"validate_nonempty","payload":{}},{"id":"next","handler":"echo","payload":"x","depends_on":["bad"]},{"id":"free","handler":"echo","payload":"ok"}])
   p=q.run_plan(); self.assertEqual(p["task_statuses"]["bad"],"failed"); self.assertEqual(p["task_statuses"]["next"],"blocked"); self.assertEqual(p["task_statuses"]["free"],"completed")
if __name__=="__main__": unittest.main()
