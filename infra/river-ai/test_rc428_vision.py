import sys,unittest,base64
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent)
)
from river_vision import intake,make_request,detect_mime,VisionInputError
class Tests(unittest.TestCase):
 def test_png_signature(self):
  data=bytes([137,80,78,71,13,10,26,10])+b"test"; self.assertEqual(intake(data)["mime"],"image/png")
 def test_jpeg_signature(self): self.assertEqual(detect_mime(bytes([255,216,255])+b"x"),"image/jpeg")
 def test_webp_signature(self): self.assertEqual(detect_mime(b"RIFFxxxxWEBPtest"),"image/webp")
 def test_request_hash_and_data(self):
  data=bytes([137,80,78,71,13,10,26,10])+b"abc"; req=make_request(data,"Describe")
  self.assertEqual(req["question"],"Describe");self.assertEqual(base64.b64decode(req["image"]),data);self.assertEqual(req["mime"],"image/png")
 def test_invalid_and_size(self):
  for x in [b"",b"not an image",b"\x00"]:
   with self.assertRaises(VisionInputError):intake(x)
  with self.assertRaises(VisionInputError):intake(bytes([137,80,78,71,13,10,26,10])+b"x"*(8*1024*1024))
 def test_question_validation(self):
  with self.assertRaises(VisionInputError):make_request(bytes([137,80,78,71,13,10,26,10])+b"x"," ")
if __name__=="__main__":unittest.main()
