import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_tools_policy import REGISTRY,decide
class Tests(unittest.TestCase):
 def test_unknown_denied(self):self.assertFalse(decide("magic").allowed)
 def test_not_allowlisted_denied(self):self.assertFalse(decide("read_status").allowed)
 def test_safe_allowlisted(self):self.assertTrue(decide("read_status",allowlist=("read_status",)).allowed)
 def test_effect_requires_approval(self):
  d=decide("shell",allowlist=("shell",));self.assertFalse(d.allowed);self.assertTrue(d.requires_confirmation)
 def test_approval(self):self.assertTrue(decide("shell",approved=True,allowlist=("shell",)).allowed)
 def test_financial_requires(self):self.assertFalse(decide("payment",allowlist=("payment",)).allowed)
if __name__=="__main__":unittest.main()
