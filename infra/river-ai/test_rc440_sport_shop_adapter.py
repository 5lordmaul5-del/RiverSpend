import unittest
from river_sport_connect import SportProfile
from river_sport_shop_adapter import build_context, recommend_from_provider

class AdapterTests(unittest.TestCase):
 def profile(self):
  return SportProfile("taekwondo","Taekwondo","combat_sports",[],["dobok","pads"],["forms"])
 def test_no_consent_never_calls_provider(self):
  ctx=build_context(self.profile(),"Dollyo Chagi",consent=False)
  self.assertEqual(recommend_from_provider(ctx,lambda q: self.fail("provider called")),[])
 def test_consent_calls_provider_with_context_and_limits_output(self):
  ctx=build_context(self.profile(),"Dollyo Chagi","pads","it",True)
  seen={}
  def provider(q):
   seen.update(q)
   return [{"id":"x1","title":"Pads","price":"12.00","currency":"EUR","stock":2,"url":"/product/x","secret":"ignored"}]
  result=recommend_from_provider(ctx,provider)
  self.assertEqual(seen["sport_id"],"taekwondo")
  self.assertEqual(result[0]["title"],"Pads")
  self.assertNotIn("secret",result[0])
 def test_missing_provider_fails_explicitly_if_consented(self):
  ctx=build_context(self.profile(),"forms",consent=True)
  with self.assertRaises(RuntimeError): recommend_from_provider(ctx)
 def test_provider_shape_and_limit_guard(self):
  ctx=build_context(self.profile(),"forms",consent=True)
  with self.assertRaises(TypeError): recommend_from_provider(ctx,lambda q:"bad")
  with self.assertRaises(ValueError): recommend_from_provider(ctx,lambda q:[],limit=11)
if __name__=="__main__": unittest.main()
