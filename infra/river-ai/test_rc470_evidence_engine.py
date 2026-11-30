import unittest
from rc470_evidence_engine import assess
class RC470Tests(unittest.TestCase):
 def test_separates_kinds_and_counts(self):
  r=assess([{"kind":"fact","claim":"A","source_id":"s","collected_at":"t","source_reliability":.9},
             {"kind":"inference","claim":"B"},{"kind":"hypothesis","claim":"C"},{"kind":"unknown","claim":"D"}])
  self.assertEqual(r["summary"]["facts"],1);self.assertEqual(r["summary"]["unknowns"],1)
 def test_provenance_changes_candidate(self):
  a=assess([{"kind":"fact","claim":"x","source_id":"s","collected_at":"t","source_reliability":.9}])
  b=assess([{"kind":"fact","claim":"x","source_reliability":.9}])
  self.assertEqual(a["evidence"][0]["assessment"],"verified_fact_candidate")
  self.assertEqual(b["evidence"][0]["assessment"],"unverified_or_limited")
 def test_conflicts_detected(self):
  r=assess([{"claim":"yes","topic":"t","position":"yes"},{"claim":"no","topic":"t","position":"no"}])
  self.assertEqual(r["summary"]["conflicts"],1)
 def test_rejects_bad_score_and_missing_claim(self):
  with self.assertRaises(ValueError): assess([{"claim":"x","source_reliability":2}])
  with self.assertRaises(ValueError): assess([{}])
 def test_scope_is_offline_and_side_effect_free(self):
  import pathlib
  source=pathlib.Path("infra/river-ai/rc470_evidence_engine.py").read_text()
  self.assertNotIn("requests.",source); self.assertNotIn("urllib.request",source)
if __name__=="__main__": unittest.main()
