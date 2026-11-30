import unittest
from pathlib import Path
SCRIPT=(Path(__file__).resolve().parent.parent.parent/"nova-check.sh").read_text()
class RC464LauncherSyntax(unittest.TestCase):
 def test_config_exports_are_actual_lines(self):
  self.assertIn('export RIVERSSAI_URL="${RIVERSSAI_URL:-${RIVERSSAI_LOCAL_URL:-http://127.0.0.1:8765}}"',SCRIPT)
  self.assertIn('export RIVERSSAI_LOCAL_URL="${RIVERSSAI_LOCAL_URL:-$RIVERSSAI_URL}"',SCRIPT)
  self.assertNotIn('\\nexport RIVERSSAI_LOCAL_URL',SCRIPT)
if __name__=="__main__":unittest.main()
