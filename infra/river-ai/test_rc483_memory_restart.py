"""RC483: persistence across reopen and owner-scoped export/delete."""
import tempfile,unittest
from pathlib import Path
from river_memory_owner import RiverMemory

class RC483Tests(unittest.TestCase):
 def test_persistence_restart_and_owner_scope(self):
  with tempfile.TemporaryDirectory() as d:
   db=str(Path(d)/"memory.sqlite")
   first=RiverMemory(db); first.save("owner-a","persistent note","test")
   first.save("owner-b","isolated note","test")
   second=RiverMemory(db)
   self.assertEqual(second.export_owner("owner-a")[0]["content"],"persistent note")
   self.assertEqual(second.export_owner("owner-b")[0]["content"],"isolated note")
   self.assertFalse(second.delete_owner("owner-a")>1)
   self.assertEqual(second.export_owner("owner-a"),[])
   self.assertEqual(second.export_owner("owner-b")[0]["content"],"isolated note")
if __name__=="__main__": unittest.main()
