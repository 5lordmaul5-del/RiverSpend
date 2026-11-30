import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parent
LAUNCHER=(ROOT/"start-nova.sh").read_text()

class LauncherPreservationTests(unittest.TestCase):
    def test_existing_config_is_loaded_before_identity_refresh(self):
        old_config=LAUNCHER.index('source .riverssai-dev.env')
        refresh=LAUNCHER.index('python3 bootstrap-local-dev.py')
        new_config=LAUNCHER.rindex('source .riverssai-dev.env')
        self.assertLess(old_config,refresh)
        self.assertLess(refresh,new_config)

    def test_model_config_defaults_and_loopback_launcher_are_present(self):
        self.assertIn('RIVERSSAI_MODEL_URL="${RIVERSSAI_MODEL_URL:-http://127.0.0.1:8081}"',LAUNCHER)
        self.assertIn('exec ./start-local.sh',LAUNCHER)
        self.assertIn('RIVERSSAI_MODEL_BACKEND',LAUNCHER)

if __name__=="__main__": unittest.main()
