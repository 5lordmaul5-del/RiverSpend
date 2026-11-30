"""RC425 tests: owner isolation, duplicate handling, export and deletion."""
import tempfile,unittest
from pathlib import Path
from river_memory_owner import RiverMemory

class MemoryTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory(); self.mem=RiverMemory(str(Path(self.tmp.name)/"mem.sqlite"))
 def tearDown(self): self.tmp.cleanup()
 def test_owner_isolation(self):
  self.mem.save("alice","project River AI")
  self.mem.save("bob","private note")
  self.assertEqual(len(self.mem.search("alice","River AI")),1)
  self.assertEqual(self.mem.search("alice","private note"),[])
 def test_duplicate_and_export_delete(self):
  self.mem.save("alice","same")
  self.mem.save("alice","same")
  self.assertEqual(len(self.mem.export_owner("alice")),1)
  self.assertEqual(self.mem.delete_owner("alice"),1)
  self.assertEqual(self.mem.export_owner("alice"),[])
 def test_invalid_owner(self):
  with self.assertRaises(ValueError): self.mem.search("", "x")
if __name__=="__main__": unittest.main()
