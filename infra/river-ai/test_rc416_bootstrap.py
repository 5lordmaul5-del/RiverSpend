import base64, os, subprocess, sys, tempfile, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SCRIPT=ROOT/"bootstrap-local-dev.py"
sys.path.insert(0,str(ROOT))
from river_ssai_jwt import HS256JWTVerifier

class BootstrapTests(unittest.TestCase):
    def test_creates_private_env_and_verifiable_separate_tokens(self):
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/"bootstrap-local-dev.py"
            target.write_text(SCRIPT.read_text())
            subprocess.run([sys.executable,str(target)],capture_output=True,text=True,check=True,env={**os.environ,"RIVERSSAI_MODEL_BACKEND":"llama.cpp","RIVERSSAI_MODEL_URL":"http://127.0.0.1:8081","RIVERSSAI_MODEL":"qwen-local","RIVERSSAI_PORT":"18765","RIVERSSAI_DB":"./isolated/test.sqlite3"})
            envfile=Path(tmp)/".riverssai-dev.env"
            self.assertTrue(envfile.exists())
            self.assertEqual(envfile.stat().st_mode & 0o777,0o600)
            values=dict(line.split("=",1) for line in envfile.read_text().splitlines() if "=" in line)
            self.assertEqual(values["RIVERSSAI_HOST"],"127.0.0.1")\n            self.assertEqual(values["RIVERSSAI_PORT"],"18765")\n            self.assertEqual(values["RIVERSSAI_DB"],"./isolated/test.sqlite3")
            self.assertEqual(values["RIVERSSAI_MODEL_BACKEND"],"llama.cpp")
            self.assertEqual(values["RIVERSSAI_MODEL_URL"],"http://127.0.0.1:8081")
            self.assertEqual(values["RIVERSSAI_MODEL"],"qwen-local")
            key=base64.b64decode(values["RIVERSSAI_JWT_KEY_B64"])
            self.assertEqual(len(key),32)
            verifier=HS256JWTVerifier(key,values["RIVERSSAI_JWT_ISSUER"],values["RIVERSSAI_JWT_AUDIENCE"])
            self.assertEqual(verifier.verify_user(values["RIVERSSAI_LOCAL_USER_TOKEN"])["subject"],"local-dev-user")
            claims=verifier.verify_worker(values["RIVERSSAI_WORKER_TOKEN"])
            self.assertEqual(claims["subject"],"local-dev-worker")
            self.assertEqual(set(claims["capabilities"]),{"echo","json_validate","metrics_report"})
            self.assertNotEqual(values["RIVERSSAI_LOCAL_USER_TOKEN"],values["RIVERSSAI_WORKER_TOKEN"])
if __name__=="__main__": unittest.main()
