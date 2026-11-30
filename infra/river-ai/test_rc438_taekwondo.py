import unittest
from taekwondo_catalog import catalog,lesson,glossary
class Tests(unittest.TestCase):
 def test_forms(self):
  self.assertEqual(len(catalog("WT_Kukkiwon")),17)
  self.assertEqual(len(catalog("ITF")),24)
 def test_lesson(self):
  x=lesson("Taegeuk Il Jang","it")
  self.assertEqual(x["form"]["korean"],"태극 1장")
  self.assertTrue(x["instructor"]["slow_motion"])
 def test_terms(self):
  self.assertEqual(glossary("it")["terms"]["front_kick"]["korean"],"앞차기")
 def test_unknown(self):
  with self.assertRaises(ValueError): lesson("unknown")
if __name__=="__main__": unittest.main()
