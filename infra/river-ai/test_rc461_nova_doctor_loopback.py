import os, subprocess, sys, unittest
from pathlib import Path

SCRIPT=Path(__file__).resolve().parent/"nova-doctor.py"

class RC461DoctorLoopbackTests(unittest.TestCase):
    def run_diag(self, model, runtime):
        env=os.environ.copy();env.update(RIVERSSAI_MODEL_URL=model,RIVERSSAI_LOCAL_URL=runtime)
        return subprocess.run([sys.executable,str(SCRIPT)],capture_output=True,text=True,env=env)
    def test_remote_model_endpoint_refused(self):
        r=self.run_diag("https://example.com","http://127.0.0.1:8765")
        self.assertNotEqual(r.returncode,0);self.assertIn("Refusing non-loopback model endpoint",r.stderr)
    def test_remote_runtime_endpoint_refused(self):
        r=self.run_diag("http://127.0.0.1:8081","https://example.com")
        self.assertNotEqual(r.returncode,0);self.assertIn("Refusing non-loopback runtime endpoint",r.stderr)

if __name__=="__main__":unittest.main()
