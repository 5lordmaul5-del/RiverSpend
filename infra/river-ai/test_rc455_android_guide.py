import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
GUIDE=(ROOT/"infra/river-ai/AVVIO-RIVERSSAI-ANDROID-TERMUX.md").read_text()

class AndroidGuideTests(unittest.TestCase):
    def test_guide_uses_repository_root_launcher(self):
        self.assertIn("bash start-nova.sh", GUIDE)
        self.assertIn("cartella principale del repository", GUIDE)
        self.assertNotIn("entra nella cartella `infra/river-ai` ed esegui", GUIDE)

    def test_preflight_command_is_root_relative(self):
        self.assertIn("bash infra/river-ai/termux-preflight.sh", GUIDE)

if __name__=="__main__": unittest.main()
