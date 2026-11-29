import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_encyclopedia import create_entry,export_entry
class Tests(unittest.TestCase):
 def test_entry_and_id(self):
  e=create_entry("Title","history","content","summary","https://example.org","Example")
  self.assertTrue(e.id.startswith("rk-"));self.assertEqual(e.domain,"history");self.assertFalse(e.review_required)
 def test_review_flag(self):
  self.assertTrue(create_entry("Law","law","x","s","https://example.org","Source").review_required)
 def test_reject(self):
  for args in [("","history","c","s","https://x","n"),("t","invalid","c","s","https://x","n"),("t","history","c","s","file://x","n")]:
   with self.assertRaises(ValueError):create_entry(*args)
 def test_export(self):
  e=create_entry("T","culture","c","s","https://example.org","Src",tags=("tag",))
  self.assertEqual(export_entry(e)["tags"],("tag",))
if __name__=="__main__":unittest.main()
