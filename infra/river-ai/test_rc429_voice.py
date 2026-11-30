import sys, unittest, base64
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_voice import intake, make_request, detect_mime, VoiceInputError
class Tests(unittest.TestCase):
 def test_wav(self): self.assertEqual(intake(b"RIFFxxxxWAVEdata")["mime"],"audio/wav")
 def test_mp3(self): self.assertEqual(detect_mime(b"ID3abc"),"audio/mpeg")
 def test_ogg_webm(self): self.assertEqual(detect_mime(b"OggSabc"),"audio/ogg"); self.assertEqual(detect_mime(bytes([26,69,223,163])+b"x"),"audio/webm")
 def test_request(self):
  audio=b"RIFFxxxxWAVEdata"; req=make_request(audio,"it")
  self.assertEqual(req["language"],"it"); self.assertEqual(base64.b64decode(req["audio"]),audio); self.assertEqual(req["task"],"transcribe")
 def test_reject(self):
  for data in (b"",b"noise",b"invalid"):
   with self.assertRaises(VoiceInputError): intake(data)
  with self.assertRaises(VoiceInputError): make_request(b"RIFFxxxxWAVEdata",task="unknown")
 def test_size_limit(self):
  with self.assertRaises(VoiceInputError): intake(b"RIFFxxxxWAVE"+b"x"*(20*1024*1024))
if __name__=="__main__": unittest.main()
