import unittest
from pathlib import Path

SCRIPT=(Path(__file__).resolve().parent/"rc421_live_smoke.py").read_text()

class RC460SmokePrivacyTests(unittest.TestCase):
    def test_only_loopback_target_allowed(self):
        self.assertIn('parsed.hostname not in {"127.0.0.1","localhost","::1"}',SCRIPT)
    def test_output_does_not_dump_model_answer(self):
        self.assertNotIn('answer_sample',SCRIPT)
        self.assertIn('"model":answer.get("model")',SCRIPT)

if __name__=="__main__":unittest.main()
