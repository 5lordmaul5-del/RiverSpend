import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
LAUNCHER=(ROOT/"start-nova.sh").read_text()

class RootLauncherTests(unittest.TestCase):
    def test_root_launcher_delegates_to_canonical_local_launcher(self):
        self.assertIn('infra/river-ai/start-nova.sh',LAUNCHER)
        self.assertIn('exec bash',LAUNCHER)
        self.assertNotIn('main',LAUNCHER.lower())

if __name__=="__main__": unittest.main()
