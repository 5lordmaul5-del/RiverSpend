import unittest
from pathlib import Path

SCRIPT=(Path(__file__).resolve().parent/"start-local.sh").read_text()

class RuntimeGuardContractTests(unittest.TestCase):
    def test_host_is_restricted_to_loopback(self):
        self.assertIn('host not in ("127.0.0.1","localhost")', SCRIPT)
        self.assertIn("Refusing non-loopback host", SCRIPT)

    def test_detects_existing_runtime_before_launch(self):
        self.assertIn("connect_ex", SCRIPT)
        self.assertIn("already in use", SCRIPT)
        self.assertIn("exec python3 river_ssai_runtime.py", SCRIPT)

if __name__=="__main__": unittest.main()
