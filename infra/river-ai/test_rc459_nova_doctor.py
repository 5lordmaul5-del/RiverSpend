import json, os, subprocess, sys, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SCRIPT=Path(__file__).resolve().parent/"nova-doctor.py"

class Tests(unittest.TestCase):
    def setUp(self): self.servers=[]
    def tearDown(self):
        for s in self.servers: s.shutdown(); s.server_close()
    def server(self, routes):
        class H(BaseHTTPRequestHandler):
            def do_GET(self):
                payload=routes.get(self.path, {"status":"ok"})
                raw=json.dumps(payload).encode()
                self.send_response(200); self.send_header("Content-Length",str(len(raw))); self.end_headers(); self.wfile.write(raw)
            def log_message(self,*a): pass
        s=HTTPServer(("127.0.0.1",0),H); threading.Thread(target=s.serve_forever,daemon=True).start(); self.servers.append(s)
        return "http://127.0.0.1:%s"%s.server_port
    def run_diag(self, backend, model_url, runtime):
        env=os.environ.copy(); env.update(RIVERSSAI_MODEL_BACKEND=backend,RIVERSSAI_MODEL_URL=model_url,RIVERSSAI_LOCAL_URL=runtime)
        return subprocess.run([sys.executable,str(SCRIPT)],capture_output=True,text=True,env=env)
    def test_llamacpp_diagnostic(self):
        model=self.server({"/v1/models":{"data":[{"id":"test-model"}]}})
        runtime=self.server({"/v1/health":{"status":"ok"}})
        r=self.run_diag("llama.cpp",model,runtime)
        self.assertEqual(r.returncode,0); self.assertIn("Available model IDs: test-model",r.stdout); self.assertIn("[OK] RiverSSAI health",r.stdout)
    def test_ollama_diagnostic(self):
        model=self.server({"/api/tags":{"models":[{"name":"test-model"}]}})
        runtime=self.server({"/v1/health":{"status":"ok"}})
        r=self.run_diag("ollama",model,runtime)
        self.assertEqual(r.returncode,0); self.assertIn("Available models: test-model",r.stdout)
if __name__=="__main__": unittest.main()
