"""Batch security/robustness checks for the loopback RiverSSAI HTTP boundary."""
import json, threading, urllib.request, urllib.error, unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from river_ssai_local_service import create_server

class FakeIntake:
    def _claims(self, token, verifier): return verifier(token)
    def submit(self, *a): return {"status": "invalid"}
class FakeWorker:
    def get_result(self, *a): return None
    def run_once(self, *a): return {"status": "denied"}

class FakeMemory:
    def __init__(self): self.saved=[]
    def search(self, owner, query, limit=8): return [{"owner": owner, "query": query, "limit": limit}]
    def save(self, owner, content, tags): self.saved.append((owner, content, tags)); return 1
class BrokenMemory:
    def search(self, *a, **k): raise RuntimeError("private backend detail")
    def save(self, *a, **k): raise RuntimeError("private backend detail")

class Tests(unittest.TestCase):
    def setUp(self):
        self.server = create_server(FakeIntake(), FakeWorker(), lambda t: "owner" if t == "valid" else None, port=0, memory=FakeMemory())
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = "http://127.0.0.1:%s" % self.server.server_port
    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
    def request(self, path, body, headers=None):
        h = {"Content-Type": "application/json"}
        h.update(headers or {})
        req = urllib.request.Request(self.base + path, data=body, headers=h, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=3) as r: return r.status, r.read()
        except urllib.error.HTTPError as e: return e.code, e.read()
    def test_duplicate_json_keys_rejected(self):
        code, _ = self.request("/v1/tasks", b'{"capability":"echo","capability":"json_validate","summary":"x","payload":{},"request_key":"k"}', {"Authorization":"Bearer valid"})
        self.assertEqual(code, 400)
    def test_nonfinite_json_rejected(self):
        code, _ = self.request("/v1/tasks", b'{"capability":"echo","summary":"x","payload":{"v":NaN},"request_key":"k"}', {"Authorization":"Bearer valid"})
        self.assertEqual(code, 400)
    def test_invalid_identity_rejected_before_task(self):
        code, _ = self.request("/v1/tasks", b'{"capability":"echo","summary":"x","payload":{},"request_key":"k"}', {"Authorization":"Bearer invalid"})
        self.assertEqual(code, 401)
    def test_transfer_encoding_rejected(self):
        code, _ = self.request("/v1/tasks", b'{}', {"Authorization":"Bearer valid","Transfer-Encoding":"chunked"})
        self.assertEqual(code, 400)
    def test_oversized_task_body_rejected(self):
        body = json.dumps({"capability":"echo","summary":"x","payload":{"blob":"x"*20000},"request_key":"k"}).encode()
        code, _ = self.request("/v1/tasks", body, {"Authorization":"Bearer valid"})
        self.assertEqual(code, 400)
    def test_duplicate_memory_search_q_rejected(self):
        req = urllib.request.Request(self.base + "/v1/ai/memory/search?q=first&q=second", headers={"Authorization":"Bearer valid"})
        try:
            with urllib.request.urlopen(req, timeout=3) as r: code = r.status
        except urllib.error.HTTPError as e: code = e.code
        self.assertEqual(code, 400)
    def test_memory_search_unknown_parameter_rejected(self):
        req = urllib.request.Request(self.base + "/v1/ai/memory/search?q=first&limit=100", headers={"Authorization":"Bearer valid"})
        try:
            with urllib.request.urlopen(req, timeout=3) as r: code = r.status
        except urllib.error.HTTPError as e: code = e.code
        self.assertEqual(code, 400)
    def test_memory_backend_exception_returns_generic_503(self):
        server = create_server(FakeIntake(), FakeWorker(), lambda t:"owner", port=0, memory=BrokenMemory())
        thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
        base = "http://127.0.0.1:%s" % server.server_port
        try:
            req = urllib.request.Request(base+"/v1/ai/memory/search?q=test", headers={"Authorization":"Bearer valid"})
            try:
                with urllib.request.urlopen(req,timeout=3) as r: code=r.status; body=r.read()
            except urllib.error.HTTPError as e: code=e.code; body=e.read()
            self.assertEqual(code,503); self.assertNotIn(b"private backend detail",body)
            req=urllib.request.Request(base+"/v1/ai/memory",data=b'{"content":"x","tags":""}',headers={"Authorization":"Bearer valid","Content-Type":"application/json"},method="POST")
            try:
                with urllib.request.urlopen(req,timeout=3) as r: code=r.status; body=r.read()
            except urllib.error.HTTPError as e: code=e.code; body=e.read()
            self.assertEqual(code,503); self.assertNotIn(b"private backend detail",body)
        finally:
            server.shutdown(); server.server_close(); thread.join()
    def test_memory_endpoints_use_verified_owner(self):
        req = urllib.request.Request(self.base + "/v1/ai/memory/search?q=alpha", headers={"Authorization":"Bearer valid"})
        with urllib.request.urlopen(req, timeout=3) as r: body=r.read()
        self.assertIn(b'"owner":"owner"', body)
        code, body = self.request("/v1/ai/memory", b'{"content":"isolated","tags":"test"}', {"Authorization":"Bearer valid"})
        self.assertEqual(code,201)
    def test_invalid_bind_and_worker_limits(self):
        with self.assertRaises(ValueError): create_server(FakeIntake(), FakeWorker(), lambda t:"owner", host="0.0.0.0")
        with self.assertRaises(ValueError): create_server(FakeIntake(), FakeWorker(), lambda t:"owner", max_workers=0)
        with self.assertRaises(ValueError): create_server(FakeIntake(), FakeWorker(), lambda t:"owner", max_workers=65)
        with self.assertRaises(ValueError): create_server(FakeIntake(), FakeWorker(), lambda t:"owner", request_timeout=0)
        with self.assertRaises(ValueError): create_server(FakeIntake(), FakeWorker(), lambda t:"owner", request_timeout=float("inf"))

    def test_json_content_type_required_for_body_routes(self):
        code, _ = self.request("/v1/tasks", b'{"capability":"echo","summary":"x","payload":{},"request_key":"k"}', {"Authorization":"Bearer valid","Content-Type":"text/plain"})
        self.assertEqual(code, 400)

    def test_security_headers_present(self):
        req = urllib.request.Request(self.base + "/v1/health")
        with urllib.request.urlopen(req, timeout=3) as r:
            self.assertEqual(r.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(r.headers.get("X-Frame-Options"), "DENY")
            self.assertEqual(r.headers.get("Referrer-Policy"), "no-referrer")

if __name__ == "__main__": unittest.main()
