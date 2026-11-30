import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_multimodal_router import route_request,build_envelope
class Tests(unittest.TestCase):
 def test_routes(self):
  for k,m in (("text","brain"),("image","vision"),("audio","voice"),("video","video"),("memory","memory"),("tool","tools")):self.assertEqual(route_request(k).module,m)
 def test_envelope(self):
  e=build_envelope("audio","stub",owner="u",request_id="r");self.assertEqual(e["module"],"voice");self.assertEqual(e["owner"],"u")
 def test_reject(self):
  for k in ("unknown","binary"):
   with self.assertRaises(ValueError):route_request(k)
  with self.assertRaises(ValueError):build_envelope("text",None)
  with self.assertRaises(ValueError):route_request("text","")
if __name__=="__main__":unittest.main()
