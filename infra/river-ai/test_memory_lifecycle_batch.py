"""Consolidated memory lifecycle regression suite."""
import tempfile,unittest,os,stat
from pathlib import Path
from river_memory_owner import RiverMemory

class MemoryLifecycleBatch(unittest.TestCase):
 def test_existing_database_permissions_are_restricted(self):
  if os.name!="posix": return
  with tempfile.TemporaryDirectory() as d:
   dbpath=Path(d)/"existing.sqlite"
   dbpath.touch()
   os.chmod(dbpath,0o644)
   RiverMemory(str(dbpath))
   self.assertEqual(stat.S_IMODE(dbpath.stat().st_mode),0o600)
 def test_search_update_delete_and_retention(self):
  with tempfile.TemporaryDirectory() as d:
   dbpath=Path(d)/"db.sqlite"
   m=RiverMemory(str(dbpath),retention_per_owner=2)
   if os.name=="posix":
    self.assertEqual(stat.S_IMODE(dbpath.stat().st_mode),0o600)
   m.save("a","alpha topic","one")
   m.save("a","beta topic","two")
   m.save("a","gamma topic","three")
   self.assertEqual(len(m.export_owner("a")),2)
   self.assertEqual(m.search("a","gamma")[0]["content"],"gamma topic")
   rows=m.export_owner("a"); target=rows[0]["id"]
   self.assertTrue(m.update("a",target,"updated gamma","edited"))
   self.assertEqual(m.search("a","updated")[0]["content"],"updated gamma")
   self.assertTrue(m.delete("a",target))
   self.assertFalse(m.delete("a",target))
   self.assertEqual(len(m.export_owner("a")),1)
   self.assertEqual(m.export_owner("b"),[])
if __name__=="__main__": unittest.main()
