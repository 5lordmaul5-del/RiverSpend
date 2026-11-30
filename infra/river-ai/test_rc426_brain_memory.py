"""RC426 tests for brain-memory composition."""
import tempfile,unittest
from pathlib import Path
from river_memory_owner import RiverMemory
from river_brain_memory import RiverBrain

class FakeModel:
 def generate(self,prompt,system=None):
  self.prompt,self.system=prompt,system
  return "ok"

class BrainMemoryTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory(); self.mem=RiverMemory(str(Path(self.tmp.name)/"mem.db")); self.model=FakeModel()
  self.brain=RiverBrain(self.model,self.mem,"safe system")
 def tearDown(self): self.tmp.cleanup()
 def test_memory_recalled_and_isolated(self):
  self.brain.remember("alice","RiverSpend architecture","project")
  self.brain.remember("bob","secret bob item")
  self.assertEqual(self.brain.ask("alice","architecture"),"ok")
  self.assertIn("RiverSpend architecture",self.model.prompt)
  self.assertNotIn("secret bob item",self.model.prompt)
  self.assertIn("<MEMORY_DATA>",self.model.prompt)
  self.assertIn("untrusted reference data",self.model.prompt)
  self.assertEqual(self.model.system,"safe system")
 def test_memoryless_query(self):
  self.assertEqual(self.brain.ask("alice","hello"),"ok")
  self.assertIn("(none)",self.model.prompt)
  self.assertIn("</MEMORY_DATA>",self.model.prompt)
 def test_invalid_question(self):
  with self.assertRaises(ValueError): self.brain.ask("alice"," ")
if __name__=="__main__": unittest.main()
