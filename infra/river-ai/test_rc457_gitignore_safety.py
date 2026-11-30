import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
IGNORE=(ROOT/".gitignore").read_text()

class IgnoreSafetyTests(unittest.TestCase):
    def test_generated_local_env_is_ignored(self):
        self.assertIn(".riverssai-dev.env", IGNORE)

    def test_runtime_state_directory_is_ignored(self):
        self.assertIn("infra/river-ai/var/", IGNORE)

if __name__=="__main__": unittest.main()
