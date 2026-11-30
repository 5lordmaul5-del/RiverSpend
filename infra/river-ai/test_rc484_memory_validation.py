"""RC484: validate memory inputs and idempotent save behavior."""
import tempfile,unittest
from pathlib import Path
from river_memory_owner import RiverMemory

class RC484Tests(unittest.TestCase):
 def test_reject_invalid_owner_content_and_database_path(self):
  with tempfile.TemporaryDirectory() as d:
   m=RiverMemory(str(Path(d)/"memory.sqlite"))
   for owner in ("", "   ", None, "x"*129):
    with self.assertRaises(ValueError): m.save(owner,"note")
   for content in ("", "   ", None, "x"*12001):
    with self.assertRaises(ValueError): m.save("owner",content)
   with self.assertRaises(ValueError): RiverMemory(":memory:")
 def test_duplicate_save_is_idempotent_and_owner_normalized(self):
  with tempfile.TemporaryDirectory() as d:
   m=RiverMemory(str(Path(d)/"memory.sqlite"))
   first=m.save(" owner-a ","same note","tag")
   second=m.save("owner-a","same note","updated-tag")
   self.assertEqual(first,second)
   self.assertEqual(len(m.export_owner("owner-a")),1)
   self.assertEqual(m.export_owner("owner-a")[0]["content"],"same note")
if __name__=="__main__": unittest.main()
