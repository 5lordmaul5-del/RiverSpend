import unittest
from river_fitness import profile,plan_contract,normalize_tier
class Tests(unittest.TestCase):
 def test_profile(self):
  p=profile(35,80,180,"general_fitness")
  self.assertEqual(p["goal"],"general_fitness")
 def test_adult_guard(self):
  with self.assertRaises(ValueError): profile(17,70,170,"strength")
 def test_tier(self):
  c=plan_contract(profile(40,90,180,"healthy_habits"),"diamond",4)
  self.assertTrue(c["nutrition"]["enabled"]); self.assertEqual(c["coach"]["avatar"],"NovaRiver")
 def test_invalid(self):
  with self.assertRaises(ValueError): normalize_tier("unlimited")
if __name__=="__main__": unittest.main()
