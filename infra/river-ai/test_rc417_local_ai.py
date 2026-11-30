import json, tempfile, threading, unittest, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_ssai_local_ai import LocalModel, PersistentMemory, LocalAI
from river_ssai_local_service import create_server

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_POST(self):
        self.server.body=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))))
        payload={"response":"local model reply"} if self.path.endswith("/api/generate") else {"choices":[{"message":{"content":"llama.cpp reply"}}]}
        raw=json.dumps(payload).encode()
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
            finally:
                srv.shutdown();srv.server_close();th.join()

    def test_llamacpp_chat_completions_backend(self):
        srv=HTTPServer(("127.0.0.1",0),Handler);th=threading.Thread(target=srv.serve_forever,daemon=True);th.start()
        try:
            model=LocalModel("http://127.0.0.1:%s"%srv.server_port,"Qwen3-1.7B-Q4_K_M.gguf",backend="llama.cpp")
            self.assertEqual(model.generate("test",system="Italian"),"llama.cpp reply")
            self.assertEqual(srv.body["model"],"Qwen3-1.7B-Q4_K_M.gguf")
            self.assertEqual(srv.body["messages"][0]["role"],"system")
            self.assertEqual(srv.body["messages"][1]["content"],"test")
            self.assertEqual(srv.body["chat_template_kwargs"],{"enable_thinking":False})
            self.assertEqual(srv.body["max_tokens"],384)
        finally:
            srv.shutdown();srv.server_close();th.join()

    def test_runtime_ai_authenticated_ask_and_memory_routes(self):
        class FakeAI:
            model=type("M",(),{"model":"fake-local"})()
            def ask(self,q,system=None): return "answer:"+q
        class FakeIntake:
            def _claims(self,token,verifier): return verifier(token)
        class FakeWorker: pass
        with tempfile.TemporaryDirectory() as tmp:
            memory=PersistentMemory(str(Path(tmp)/"memory.db"))
            server=create_server(FakeIntake(),FakeWorker(),lambda t:"owner" if t=="good" else None,port=0,local_ai=FakeAI(),memory=memory)
            th=threading.Thread(target=server.serve_forever,daemon=True);th.start()
            base="http://127.0.0.1:%s"%server.server_port
            def post(path,body,token="good"):
                req=urllib.request.Request(base+path,data=json.dumps(body).encode(),headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},method="POST")
                with urllib.request.urlopen(req,timeout=3) as resp:return resp.status,json.loads(resp.read())
            try:
                code,data=post("/v1/ai/ask",{"question":"hello"})
                self.assertEqual(code,200);self.assertEqual(data["answer"],"answer:hello")
                code,data=post("/v1/ai/memory",{"content":"RiverCloud project","tags":"project"})
                self.assertEqual(code,201);self.assertIn("RiverCloud",memory.context("RiverCloud"))
                req=urllib.request.Request(base+"/v1/ai/memory/search?q=RiverCloud",headers={"Authorization":"Bearer good"})
                with urllib.request.urlopen(req,timeout=3) as resp:
                    results=json.loads(resp.read())["results"]
                self.assertTrue(any("RiverCloud" in item["content"] for item in results))
                with self.assertRaises(urllib.error.HTTPError):
                    urllib.request.urlopen(urllib.request.Request(base+"/v1/ai/memory/search?q=RiverCloud",headers={"Authorization":"Bearer bad"}),timeout=3)
                with self.assertRaises(urllib.error.HTTPError) as malformed:
                    urllib.request.urlopen(urllib.request.Request(base+"/v1/ai/memory/search?q",headers={"Authorization":"Bearer good"}),timeout=3)
                self.assertEqual(malformed.exception.code,400)
                with self.assertRaises(urllib.error.HTTPError):post("/v1/ai/ask",{"question":"hello"},"bad")
            finally:
                server.shutdown();server.server_close();th.join()

if __name__=="__main__":unittest.main()
