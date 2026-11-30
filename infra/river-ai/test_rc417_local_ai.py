"""Integrated local model and owner-scoped HTTP AI/memory tests."""
import json, tempfile, threading, unittest, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_ssai_local_ai import LocalModel
from river_memory_owner import RiverMemory
from river_brain_memory import RiverBrain
from river_ssai_local_service import create_server

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_POST(self):
        self.server.body=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))))
        payload={"response":"local model reply"} if self.path.endswith("/api/generate") else {"choices":[{"message":{"content":"llama.cpp reply"}}]}
        raw=json.dumps(payload).encode()
        self.send_response(200);self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)

class Tests(unittest.TestCase):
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
        finally: srv.shutdown();srv.server_close();th.join()

    def test_owner_scoped_brain_is_integrated_with_authenticated_routes(self):
        class FakeIntake:
            def _claims(self,token,verifier): return verifier(token)
        class FakeWorker: pass
        class CaptureModel:
            model="fake-local"
            def generate(self,prompt,system=None): self.prompt=prompt; return "answer"
        with tempfile.TemporaryDirectory() as tmp:
            memory=RiverMemory(str(Path(tmp)/"memory.db"))
            model=CaptureModel()
            brain=RiverBrain(model,memory)
            class ScopedAI:
                def __init__(self): self.model=model
                def ask(self,owner,question,system=None):
                    return RiverBrain(self.model,memory,system_prompt=system).ask(owner,question)
            server=create_server(FakeIntake(),FakeWorker(),lambda t: t if t in ("alice","bob") else None,port=0,local_ai=ScopedAI(),memory=memory)
            th=threading.Thread(target=server.serve_forever,daemon=True);th.start()
            base="http://127.0.0.1:%s"%server.server_port
            def post(path,body,token):
                req=urllib.request.Request(base+path,data=json.dumps(body).encode(),headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},method="POST")
                with urllib.request.urlopen(req,timeout=3) as resp:return resp.status,json.loads(resp.read())
            def get(path,token):
                req=urllib.request.Request(base+path,headers={"Authorization":"Bearer "+token})
                with urllib.request.urlopen(req,timeout=3) as resp:return json.loads(resp.read())
            try:
                self.assertEqual(post("/v1/ai/memory",{"content":"Alice private RiverCloud note","tags":"private"},"alice")[0],201)
                self.assertEqual(post("/v1/ai/memory",{"content":"Bob private note","tags":"private"},"bob")[0],201)
                code,data=post("/v1/ai/ask",{"question":"RiverCloud"},"alice")
                self.assertEqual(code,200);self.assertEqual(data["answer"],"answer")
                self.assertIn("Alice private RiverCloud note",model.prompt)
                self.assertNotIn("Bob private note",model.prompt)
                results=get("/v1/ai/memory/search?q=RiverCloud","alice")["results"]
                self.assertTrue(any("Alice private" in item["content"] for item in results))
                self.assertFalse(any("Bob private" in item["content"] for item in results))
                with self.assertRaises(urllib.error.HTTPError):get("/v1/ai/memory/search?q=RiverCloud","invalid")
                with self.assertRaises(urllib.error.HTTPError):post("/v1/ai/ask",{"question":"hello"},"invalid")
            finally: server.shutdown();server.server_close();th.join()

if __name__=="__main__":unittest.main()
