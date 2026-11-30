import unittest
from pathlib import Path
SCRIPT=(Path(__file__).resolve().parent.parent.parent/"nova-check.sh").read_text()
class RC462CheckLauncherTests(unittest.TestCase):
 def test_root_script_runs_safe_diagnostics(self):
  self.assertIn('termux-preflight.sh',SCRIPT)
  self.assertIn('nova-doctor.py',SCRIPT)
  self.assertIn('rc419_readiness.py',SCRIPT)
 def test_loads_local_config_if_present(self):
  self.assertIn('.riverssai-dev.env',SCRIPT)
  self.assertIn('source "$AI/.riverssai-dev.env"',SCRIPT)
if __name__=="__main__": unittest.main()
