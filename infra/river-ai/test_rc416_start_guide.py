import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parent
class StartGuideContract(unittest.TestCase):
 def test_guide_matches_launcher_and_runtime_contract(self):
  guide=(ROOT/"RIVERSSAI-START-HERE.md").read_text()
  launcher=(ROOT/"run-local.sh").read_text()
  runtime=(ROOT/"start-local.sh").read_text()
  for token in ("./run-local.sh","/v1/health","Ctrl+C","Python 3.11","synthetic"):
   self.assertIn(token,guide)
  self.assertIn("bootstrap-local-dev.py",launcher)
  self.assertIn("exec ./start-local.sh",launcher)
  self.assertIn("127.0.0.1",runtime)
  self.assertIn("RIVERSSAI_JWT_KEY_B64",runtime)
if __name__=="__main__": unittest.main()
