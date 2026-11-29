import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_academy import curriculum,lesson
class Tests(unittest.TestCase):
 def test_levels(self):
  for l in ("primary","lower_secondary","upper_secondary","university","adult_learning"):self.assertTrue(curriculum(l)["subjects"])
 def test_subjects_and_lesson(self):
  x=lesson("primary","mathematics","Addition",["add numbers"],"Practice content",["1+1"])
  self.assertEqual(x["level"],"primary")
 def test_reject(self):
  for l in ("invalid",None):
   with self.assertRaises(ValueError):curriculum(l)
  with self.assertRaises(ValueError):lesson("primary","physics","x",["o"],"c")
  with self.assertRaises(ValueError):lesson("primary","mathematics","",["o"],"c")
if __name__=="__main__":unittest.main()
