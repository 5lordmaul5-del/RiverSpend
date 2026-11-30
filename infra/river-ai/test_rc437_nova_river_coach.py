import unittest
from nova_river_coach import session
class Tests(unittest.TestCase):
 def test_demo(self):
  s=session("exercise_demo","squat","it")
  self.assertEqual(s["coach"],"NovaRiver")
  self.assertTrue(s["animation_contract"]["camera"].startswith("full"))
 def test_bad_mode(self):
  with self.assertRaises(ValueError): session("invalid")
if __name__=="__main__": unittest.main()
