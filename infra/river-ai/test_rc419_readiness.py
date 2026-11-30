import json, os, subprocess, sys, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SCRIPT=Path(__file__).resolve().parent/"rc419_readiness.py"

class Tests(unittest.TestCase):
    def setUp(self): self.servers=[]
    def tearDown(self):
        for s in self.servers:s.shutdown();s.server_close()
    def server(self,payload):
        class H(BaseHTTPRequestHandler):
            def do_GET(self):
                raw=json.dumps(payload).encode();self.send_response(200);self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
            def log_message(self,*a):pass
        s=HTTPServer(("127.0.0.1",0),H);t=threading.Thread(target=s.serve_forever,daemon=True);t.start();self.servers.append(s);return "http://127.0.0.1:%s"%s.server_port
    def run_diag(self,runtime,model_url,model="qwen2.5:3b",backend="ollama"):
        env=os.environ.copy();env.update(RIVERSSAI_URL=runtime,RIVERSSAI_MODEL_URL=model_url,RIVERSSAI_MODEL=model,RIVERSSAI_MODEL_BACKEND=backend)
        return subprocess.run([sys.executable,str(SCRIPT)],capture_output=True,text=True,env=env)
    def test_ready_when_runtime_and_model_present(self):
        runtime=self.server({"status":"ok"});ollama=self.server({"models":[{"name":"qwen2.5:3b"}]})
        result=self.run_diag(runtime,ollama);self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertTrue(json.loads(result.stdout)["ready"])
    def test_not_ready_when_model_missing(self):
        runtime=self.server({"status":"ok"});ollama=self.server({"models":[{"name":"other:latest"}]})
        result=self.run_diag(runtime,ollama);self.assertEqual(result.returncode,1);self.assertFalse(json.loads(result.stdout)["ready"])
    def test_ready_with_llamacpp_endpoint(self):
        runtime=self.server({"status":"ok"});llama=self.server({"data":[{"id":"Qwen3-1.7B-Q4_K_M.gguf"}]})
        result=self.run_diag(runtime,llama,"Qwen3-1.7B-Q4_K_M.gguf","llama.cpp")
        self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertTrue(json.loads(result.stdout)["ready"])
    def test_llamacpp_model_match_accepts_tag_suffix(self):
        runtime=self.server({"status":"ok"});llama=self.server({"data":[{"id":"Qwen3-1.7B-Q4_K_M.gguf:latest"}]})
        result=self.run_diag(runtime,llama,"Qwen3-1.7B-Q4_K_M.gguf","llama.cpp")
        self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertTrue(json.loads(result.stdout)["ready"])
    def test_not_ready_when_runtime_unreachable(self):
        ollama=self.server({"models":[{"name":"qwen2.5:3b"}]})
        result=self.run_diag("http://127.0.0.1:1",ollama);self.assertEqual(result.returncode,1);self.assertFalse(json.loads(result.stdout)["ready"])
if __name__=="__main__":unittest.main()
