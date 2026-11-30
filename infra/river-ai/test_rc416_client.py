import json, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_ssai_client import request

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send_json(self,status,obj):
        raw=json.dumps(obj).encode(); self.send_response(status); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def do_GET(self):
        if self.path=="/v1/health": self.send_json(200,{"status":"ok"})
        elif self.path=="/v1/tasks/task-123/result": self.send_json(200,{"result":{"text":"hello"}})
        else: self.send_json(404,{"error":"not_found"})
    def do_POST(self):
        if self.path!="/v1/tasks": return self.send_json(404,{"error":"not_found"})
        self.server.body=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))))
        self.server.auth=self.headers.get("Authorization")
        self.send_json(201,{"status":"accepted","task_id":"task-123"})
class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=HTTPServer(("127.0.0.1",0),Handler); cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True); cls.thread.start(); cls.base="http://127.0.0.1:%d"%cls.server.server_address[1]
    @classmethod
    def tearDownClass(cls): cls.server.shutdown(); cls.server.server_close(); cls.thread.join(timeout=2)
    def test_health(self): self.assertEqual(request(self.base,"/v1/health"),(200,{"status":"ok"}))
    def test_submit_auth_body(self):
        body={"capability":"echo","summary":"test","payload":{"text":"hello"},"request_key":"k1"}; code,data=request(self.base,"/v1/tasks","POST","user-token",body); self.assertEqual(code,201); self.assertEqual(data["task_id"],"task-123"); self.assertEqual(self.server.body,body); self.assertEqual(self.server.auth,"Bearer user-token")
    def test_result(self): self.assertEqual(request(self.base,"/v1/tasks/task-123/result",token="user-token"),(200,{"result":{"text":"hello"}}))
if __name__=="__main__": unittest.main()
