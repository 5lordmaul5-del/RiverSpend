"""RC414 diagnostics smoke tests: never disclose key material."""
import os, subprocess, sys, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SCRIPT=ROOT/"diagnose-local.py"
class DiagnosticsTests(unittest.TestCase):
    def run_diag(self, env):
        clean={k:v for k,v in os.environ.items() if not k.startswith("RIVERSSAI_")}
        clean.update(env)
        return subprocess.run([sys.executable,str(SCRIPT)],env=clean,capture_output=True,text=True)
    def test_missing_config_fails_and_names_missing_vars(self):
        r=self.run_diag({})
        self.assertNotEqual(r.returncode,0)
        self.assertIn("RIVERSSAI_JWT_KEY_B64",r.stdout)
    def test_valid_synthetic_config_passes_and_masks_key(self):
        import base64
        secret=base64.b64encode(b"x"*32).decode()
        r=self.run_diag({"RIVERSSAI_JWT_KEY_B64":secret,"RIVERSSAI_JWT_ISSUER":"test-issuer","RIVERSSAI_JWT_AUDIENCE":"test-aud"})
        self.assertEqual(r.returncode,0,r.stdout+r.stderr)
        self.assertNotIn(secret,r.stdout+r.stderr)
    def test_non_loopback_rejected(self):
        import base64
        r=self.run_diag({"RIVERSSAI_JWT_KEY_B64":base64.b64encode(b"x"*32).decode(),"RIVERSSAI_JWT_ISSUER":"test-issuer","RIVERSSAI_JWT_AUDIENCE":"test-aud","RIVERSSAI_HOST":"0.0.0.0"})
        self.assertNotEqual(r.returncode,0)
        self.assertIn("non-loopback",r.stdout)
if __name__=="__main__": unittest.main()
