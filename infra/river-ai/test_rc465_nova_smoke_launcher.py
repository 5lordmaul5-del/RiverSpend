import unittest
from pathlib import Path
SCRIPT=(Path(__file__).resolve().parent.parent.parent/"nova-smoke.sh").read_text()
class RC465SmokeLauncher(unittest.TestCase):
 def test_requires_local_env_and_execs_smoke(self):
  self.assertIn('.riverssai-dev.env',SCRIPT)
  self.assertIn('rc421_live_smoke.py',SCRIPT)
  self.assertIn('source "$ENV_FILE"',SCRIPT)
 def test_root_runtime_target_default_is_loopback(self):
  self.assertIn('127.0.0.1:8765',SCRIPT)
if __name__=="__main__":unittest.main()
