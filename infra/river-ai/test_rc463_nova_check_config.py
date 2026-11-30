import unittest
from pathlib import Path
SCRIPT=(Path(__file__).resolve().parent.parent.parent/"nova-check.sh").read_text()
class RC463ConfigNormalization(unittest.TestCase):
 def test_runtime_url_normalized_from_bootstrap_variable(self):
  self.assertIn('RIVERSSAI_URL="${RIVERSSAI_URL:-${RIVERSSAI_LOCAL_URL:-http://127.0.0.1:8765}}"',SCRIPT)
  self.assertIn('export RIVERSSAI_LOCAL_URL="${RIVERSSAI_LOCAL_URL:-$RIVERSSAI_URL}"',SCRIPT)
if __name__=="__main__":unittest.main()
