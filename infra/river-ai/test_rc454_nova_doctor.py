import json, os, subprocess, sys, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SCRIPT=Path(__file__).resolve().parent/"nova-doctor.py"

class DoctorTests(unittest.TestCase):
    def setUp(self): self.servers=[]
    def tearDown(self):
        for s in self.servers: s.shutdown(); s.server_close()
    def server(self,routes):
        class H(BaseHTTPRequestHandler):
            def do_GET(self):
                payload=routes.get(self.path,{})
                raw=json.dumps(payload).encode()
                self.send_response(200);self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
            def log_message(self,*a):pass
        s=HTTPServer(("127.0.0.1",0),H);threading.Thread(target=s.serve_forever,daemon=True).start();self.servers.append(s)
        return "http://127.0.0.1:%s"%s.server_port
    def run_diag(self,b,url,runtime):
        env=os.environ.copy();env.update(RIVERSSAI_MODEL_BACKEND=b,RIVERSSAI_MODEL_URL=url,RIVERSSAI_LOCAL_URL=runtime)
        return subprocess.run([sys.executable,str(SCRIPT)],capture_output=True,text=True,env=env)
    def test_llamacpp_outputs_model_ids(self):
        model=self.server({"/v1/models":{"data":[{"id":"nova-test"}]}});runtime=self.server({"/v1/health":{"status":"ok"}})
        r=self.run_diag("llama.cpp",model,runtime);self.assertEqual(r.returncode,0);self.assertIn("nova-test",r.stdout);self.assertIn("[OK] RiverSSAI health",r.stdout)
    def test_ollama_outputs_model_names(self):
        model=self.server({"/api/tags":{"models":[{"name":"nova-test"}]}});runtime=self.server({"/v1/health":{"status":"ok"}})
        r=self.run_diag("ollama",model,runtime);self.assertEqual(r.returncode,0);self.assertIn("nova-test",r.stdout)
    def test_unreachable_services_are_reported_without_leaking_secrets(self):
        r=self.run_diag("llama.cpp","http://127.0.0.1:1","http://127.0.0.1:1")
        self.assertEqual(r.returncode,0)
        self.assertIn("[FAIL] llama.cpp models",r.stdout)
        self.assertIn("[FAIL] RiverSSAI health",r.stdout)
        self.assertNotIn("Bearer",r.stdout)
if __name__=="__main__":unittest.main()
