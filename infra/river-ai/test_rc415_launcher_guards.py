"""Launcher guard tests. They exercise rejection paths without launching a server."""
import os, subprocess, unittest
from pathlib import Path
SCRIPT=Path(__file__).resolve().parent/"start-local.sh"
class LauncherGuardTests(unittest.TestCase):
    def run_script(self, overrides):
        env={k:v for k,v in os.environ.items() if not k.startswith("RIVERSSAI_")}
        env.update(overrides)
        return subprocess.run(["bash",str(SCRIPT)],env=env,capture_output=True,text=True,timeout=15)
    def test_missing_config_stops_before_server(self):
        r=self.run_script({})
        self.assertNotEqual(r.returncode,0)
        self.assertIn("Configuration incomplete",r.stderr)
    def test_bad_base64_rejected(self):
        r=self.run_script({"RIVERSSAI_JWT_KEY_B64":"not base64!","RIVERSSAI_JWT_ISSUER":"test","RIVERSSAI_JWT_AUDIENCE":"test"})
        self.assertNotEqual(r.returncode,0)
        self.assertIn("not valid base64",r.stderr)
    def test_short_key_rejected(self):
        import base64
        r=self.run_script({"RIVERSSAI_JWT_KEY_B64":base64.b64encode(b"short").decode(),"RIVERSSAI_JWT_ISSUER":"test","RIVERSSAI_JWT_AUDIENCE":"test"})
        self.assertNotEqual(r.returncode,0)
        self.assertIn("at least 32 bytes",r.stderr)
    def test_non_loopback_rejected(self):
        import base64
        r=self.run_script({"RIVERSSAI_JWT_KEY_B64":base64.b64encode(b"x"*32).decode(),"RIVERSSAI_JWT_ISSUER":"test","RIVERSSAI_JWT_AUDIENCE":"test","RIVERSSAI_HOST":"0.0.0.0"})
        self.assertNotEqual(r.returncode,0)
        self.assertIn("non-loopback",r.stderr)
if __name__=="__main__": unittest.main()
