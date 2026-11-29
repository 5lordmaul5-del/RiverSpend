import json, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_ssai_local_ai import LocalModel, PersistentMemory, LocalAI

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_POST(self):
        self.server.body=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))))
        raw=json.dumps({"response":"local model reply"}).encode()
        self.send_response(200);self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
class Tests(unittest.TestCase):
    def test_memory_persist_recall_and_model_contract(self):
        with tempfile.TemporaryDirectory() as tmp:
            mem=PersistentMemory(str(Path(tmp)/"memory.db"))
            mem.save("RiverSSAI deve ricordare il progetto RiverCloud","progetto")
            self.assertIn("RiverCloud",mem.context("RiverCloud"))
            mem2=PersistentMemory(str(Path(tmp)/"memory.db"))
            self.assertIn("RiverCloud",mem2.context("RiverCloud"))
            srv=HTTPServer(("127.0.0.1",0),Handler);th=threading.Thread(target=srv.serve_forever,daemon=True);th.start()
            try:
                model=LocalModel("http://127.0.0.1:%s"%srv.server_port,"test-model")
                ai=LocalAI(model,mem2)
                self.assertEqual(ai.ask("RiverCloud"),"local model reply")
                self.assertEqual(srv.body["model"],"test-model")
                self.assertIn("RiverCloud",srv.body["prompt"])
            finally:srv.shutdown();srv.server_close();th.join()
if __name__=="__main__":unittest.main()
