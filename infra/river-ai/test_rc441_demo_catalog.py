import unittest
from river_sport_connect import SportProfile
from river_sport_shop_adapter import build_context
from river_sport_demo_catalog import search_demo_catalog

class DemoCatalogTests(unittest.TestCase):
 def test_opt_in_and_matching_catalog_items(self):
  profile=SportProfile("taekwondo","Taekwondo","combat_sports",[],["pads","dobok"],["forms"])
  context=build_context(profile,"sparring","pads","it",True)
  catalog=[
   {"id":"1","title":"Protezione sparring","description":"pads protective gear","price":"20","currency":"EUR","stock":4},
   {"id":"2","title":"Lampada","description":"lighting","price":"5","stock":10},
  ]
  result=search_demo_catalog(context,catalog)
  self.assertEqual(len(result),1)
  self.assertEqual(result[0]["id"],"1")
 def test_no_consent_returns_no_results(self):
  profile=SportProfile("tennis","Tennis","racket_sports",[],["racket"],["serve"])
  context=build_context(profile,"serve",consent=False)
  self.assertEqual(search_demo_catalog(context,[{"id":"x","title":"racket"}]),[])
if __name__=="__main__":unittest.main()
