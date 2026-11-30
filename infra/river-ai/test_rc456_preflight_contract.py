import unittest
from pathlib import Path

SCRIPT=(Path(__file__).resolve().parent/"termux-preflight.sh").read_text()

class PreflightContractTests(unittest.TestCase):
    def test_probe_targets_are_loopback_only(self):
        self.assertIn("127.0.0.1", SCRIPT)
        self.assertNotIn("0.0.0.0", SCRIPT)

    def test_diagnostics_do_not_install_or_download(self):
        for forbidden in ("apt install", "pkg install", "pip install", "ollama pull"):
            self.assertNotIn(forbidden, SCRIPT)
        self.assertIn("No installs, model downloads", SCRIPT)

if __name__=="__main__": unittest.main()
