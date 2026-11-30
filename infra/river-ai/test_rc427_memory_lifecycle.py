"""RC427 memory lifecycle tests."""
import tempfile,unittest
from pathlib import Path
from river_memory_owner import RiverMemory
class Tests(unittest.TestCase):
 def setUp(self): self.tmp=tempfile.TemporaryDirectory(); self.mem=RiverMemory(str(Path(self.tmp.name)/"db.sqlite"),retention_per_owner=2)
 def tearDown(self): self.tmp.cleanup()
 def test_update_delete_owner_scoped(self):
  a=self.mem.save("alice","first","tag"); self.mem.save("bob","private")
  self.assertFalse(self.mem.update("bob",a,"hijack")); self.assertTrue(self.mem.update("alice",a,"updated","new"))
  self.assertEqual(self.mem.export_owner("alice")[0]["content"],"updated")
  self.assertFalse(self.mem.delete("bob",a)); self.assertTrue(self.mem.delete("alice",a))
 def test_retention_and_export(self):
  self.mem.save("a","one"); self.mem.save("a","two"); self.mem.save("a","three")
  exported=self.mem.export_owner("a"); self.assertEqual(len(exported),2); self.assertEqual([x["content"] for x in exported],["two","three"])
 def test_validations(self):
  with self.assertRaises(ValueError): self.mem.update("a",0,"x")
  with self.assertRaises(ValueError): self.mem.delete("a",-1)
if __name__=="__main__": unittest.main()
