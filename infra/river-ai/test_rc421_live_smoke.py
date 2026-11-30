import json,os,subprocess,sys,threading,unittest
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
SCRIPT=Path(__file__).resolve().parent/"rc421_live_smoke.py"

class SmokeTests(unittest.TestCase):
    def setUp(self):
        self.calls=[]
        calls=self.calls
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path=="/v1/health":
                    raw=json.dumps({"status":"ok"}).encode();self.send_response(200);self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
                elif self.path.startswith("/v1/ai/memory/search?q="):
                    query=__import__("urllib.parse",fromlist=["parse_qs"]).parse_qs(__import__("urllib.parse",fromlist=["urlparse"]).urlparse(self.path).query).get("q",[""])[0]; raw=json.dumps({"results":[{"content":query}]}).encode();self.send_response(200);self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
                else:self.send_error(404)
            def do_POST(self):
                body=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))));calls.append((self.path,body))
                if self.path=="/v1/ai/ask":
                    question=body.get("question","")
                    data={"answer":"mock model response","model":"fake"}
                elif self.path=="/v1/ai/memory":data={"saved":True,"id":1}
                else:self.send_error(404);return
                raw=json.dumps(data).encode();self.send_response(200 if self.path.endswith("/ask") else 201);self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
            def log_message(self,*a):pass
        self.server=HTTPServer(("127.0.0.1",0),Handler);self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
    def tearDown(self):self.server.shutdown();self.server.server_close();self.thread.join()
    def test_smoke_sequence(self):
        env=os.environ.copy();env["RIVERSSAI_URL"]="http://127.0.0.1:%d"%self.server.server_port;env["RIVERSSAI_LOCAL_USER_TOKEN"]="test-token"
        r=subprocess.run([sys.executable,str(SCRIPT)],env=env,capture_output=True,text=True,timeout=10)
        self.assertEqual(r.returncode,0,r.stdout+r.stderr)
        self.assertEqual([x[0] for x in self.calls],["/v1/ai/ask","/v1/ai/memory","/v1/ai/ask"])
        self.assertIn("smoke-test passed",r.stdout)
    def test_token_missing_fails_cleanly(self):
        env=os.environ.copy();env.pop("RIVERSSAI_LOCAL_USER_TOKEN",None)
        r=subprocess.run([sys.executable,str(SCRIPT)],env=env,capture_output=True,text=True,timeout=10)
        self.assertEqual(r.returncode,1);self.assertIn("Missing",r.stderr)

if __name__=="__main__":unittest.main()
