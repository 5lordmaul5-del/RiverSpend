import unittest
from rc473_review_gateway import validate
class Tests(unittest.TestCase):
 def test_valid(self):
  r=validate({"status":"review_required","automatic_decision":False,"evidence":[{"id":"1","kind":"fact","claim":"x","quality_score":0.8,"source_id":"s","reference":"ref"}],"contradictions":[]})
  self.assertTrue(r["accepted"]); self.assertFalse(r["automatic_decision"])
 def test_invalids(self):
  self.assertFalse(validate({"evidence":"bad"})["accepted"])
  self.assertFalse(validate({"automatic_decision":True,"evidence":[]})["accepted"])
  self.assertFalse(validate({"evidence":[{"kind":"bad","claim":"x"}]})["accepted"])
  self.assertFalse(validate({"evidence":[{"id":"x","kind":"fact","claim":"a"},{"id":"x","kind":"fact","claim":"b"}]})["accepted"])
 def test_warnings(self):
  r=validate({"evidence":[{"kind":"unknown","claim":"uncertain"}]})
  self.assertTrue(r["accepted"]); self.assertGreater(len(r["warnings"]),0)
if __name__=="__main__":unittest.main()
