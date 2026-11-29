import base64, os, subprocess, sys, tempfile, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SCRIPT=ROOT/"bootstrap-local-dev.py"
class BootstrapTests(unittest.TestCase):
    def test_creates_private_env_with_distinct_valid_tokens(self):
        with tempfile.TemporaryDirectory() as tmp:
            # Copy script to isolated folder to avoid touching repository-local secrets.
            target=Path(tmp)/"bootstrap-local-dev.py"
            target.write_text(SCRIPT.read_text())
            r=subprocess.run([sys.executable,str(target)],capture_output=True,text=True,check=True)
            envfile=Path(tmp)/".riverssai-dev.env"
            self.assertTrue(envfile.exists(),r.stdout)
            self.assertEqual(envfile.stat().st_mode & 0o777,0o600)
            values=dict(line.split("=",1) for line in envfile.read_text().splitlines() if "=" in line)
            self.assertEqual(values["RIVERSSAI_HOST"],"127.0.0.1")
            self.assertEqual(len(base64.b64decode(values["RIVERSSAI_JWT_KEY_B64"])),32)
            self.assertNotEqual(values["RIVERSSAI_LOCAL_USER_TOKEN"],values["RIVERSSAI_WORKER_TOKEN"])
            for token in (values["RIVERSSAI_LOCAL_USER_TOKEN"],values["RIVERSSAI_WORKER_TOKEN"]):
                self.assertEqual(len(token.split(".")),3)
if __name__=="__main__": unittest.main()
