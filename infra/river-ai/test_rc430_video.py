import sys,unittest,base64
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_video import intake,make_request,detect_mime,VideoInputError
class Tests(unittest.TestCase):
 def test_mp4(self):self.assertEqual(intake(b"xxxxftypmp42")["mime"],"video/mp4")
 def test_webm(self):self.assertEqual(detect_mime(bytes([26,69,223,163])+b"x"),"video/webm")
 def test_avi(self):self.assertEqual(detect_mime(b"RIFFxxxxAVI "), "video/avi")
 def test_request(self):
  v=b"xxxxftypmp42";r=make_request(v);self.assertEqual(base64.b64decode(r["video"]),v);self.assertEqual(r["sampling"],"keyframes")
 def test_reject(self):
  for x in (b"",b"bad",b"notvideo"):
   with self.assertRaises(VideoInputError):intake(x)
  with self.assertRaises(VideoInputError):make_request(b"xxxxftypmp42",task="execute")
 def test_limit(self):
  with self.assertRaises(VideoInputError):intake(b"xxxxftyp"+b"x"*(50*1024*1024))
if __name__=="__main__":unittest.main()
