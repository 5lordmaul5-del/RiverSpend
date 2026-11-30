"""Consolidated River Brain/memory boundary integration tests."""
import tempfile,unittest
from pathlib import Path
from river_memory_owner import RiverMemory
from river_brain_memory import RiverBrain

class FakeModel:
 def generate(self,prompt,system=None): self.prompt,self.system=prompt,system; return "ok"
class BrainMemoryBatch(unittest.TestCase):
 def test_owner_scoped_recall_and_untrusted_context_boundary(self):
  with tempfile.TemporaryDirectory() as d:
   m=RiverMemory(str(Path(d)/"memory.sqlite")); model=FakeModel(); brain=RiverBrain(model,m,system_prompt="stable system")
   brain.remember("alice","alice private note")
   brain.remember("bob","bob private note")
   brain.ask("alice","question")
   self.assertIn("alice private note",model.prompt)
   self.assertNotIn("bob private note",model.prompt)
   self.assertIn("untrusted reference data",model.prompt)
   self.assertIn("<MEMORY_DATA>",model.prompt)
   self.assertEqual(model.system,"stable system")
   brain.ask("bob","question")
   self.assertIn("bob private note",model.prompt)
   self.assertNotIn("alice private note",model.prompt)
 def test_invalid_model_adapter_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   with self.assertRaises(TypeError): RiverBrain(object(),RiverMemory(str(Path(d)/"db.sqlite")))
if __name__=="__main__": unittest.main()
