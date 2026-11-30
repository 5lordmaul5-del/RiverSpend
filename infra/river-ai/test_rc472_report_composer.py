import unittest
from rc472_report_composer import compose

class RC472Tests(unittest.TestCase):
    def test_sections_and_review_flag(self):
        p={"pipeline":"RC471","report_title":"Test","evidence":[
          {"id":"F1","kind":"fact","claim":"Claim A","source_id":"src","quality_score":0.9,"reference":"url"},
          {"id":"I1","kind":"inference","claim":"Claim B"},
          {"id":"H1","kind":"hypothesis","claim":"Claim C"},
          {"id":"U1","kind":"unknown","claim":"Claim D"}],"contradictions":[{"topic":"x","positions":{"a":["1"],"b":["2"]}}]}
        r=compose(p)
        self.assertIn("Documented facts",r["markdown"])
        self.assertIn("Claim B",r["markdown"])
        self.assertIn("Claim C",r["markdown"])
        self.assertIn("Claim D",r["markdown"])
        self.assertIn("Contradictions",r["markdown"])
        self.assertEqual(r["uncertainty"],"high")
        self.assertFalse(r["automatic_decision"])
        self.assertEqual(r["status"],"review_required")
    def test_empty_report(self):
        r=compose({"evidence":[]})
        self.assertIn("None recorded.",r["markdown"])
        self.assertEqual(r["uncertainty"],"low")
    def test_bad_shapes_and_claim(self):
        with self.assertRaises(ValueError): compose([])
        with self.assertRaises(ValueError): compose({"evidence":"bad"})
        with self.assertRaises(ValueError): compose({"evidence":[{"kind":"fact"}]})
        with self.assertRaises(ValueError): compose({"evidence":[{"kind":"other","claim":"x"}]})
if __name__=="__main__": unittest.main()
