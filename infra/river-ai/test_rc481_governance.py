import tempfile,unittest
from rc481_governance import Governance
class TestRC481(unittest.TestCase):
 def test_review_path(self):
  with tempfile.TemporaryDirectory() as d:
   g=Governance(d);g.create("task-1","test task");g.transition("planned");g.transition("ready_for_review")
   with self.assertRaises(ValueError):g.transition("approved")
   g.transition("approved",reviewer="human",decision_note="reviewed")
   self.assertEqual(g.inspect()["state"],"approved")
   g.transition("completed");self.assertEqual(g.inspect()["state"],"completed")
 def test_reject_and_illegal_transition(self):
  with tempfile.TemporaryDirectory() as d:
   g=Governance(d);g.create("task-2","another");g.transition("planned");g.transition("ready_for_review");g.transition("rejected",reviewer="human")
   with self.assertRaises(ValueError):g.transition("completed")
   g.transition("planned")
if __name__=="__main__":unittest.main()
