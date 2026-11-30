import unittest
from river_sport_connect import SportProfile, SPORT_CATEGORIES, validate_profile, build_shop_request, recommendation_policy

class SportConnectTests(unittest.TestCase):
    def test_category_catalog_is_global_breadth(self):
        self.assertIn("combat_sports", SPORT_CATEGORIES)
        self.assertIn("adaptive_sports", SPORT_CATEGORIES)
        self.assertIn("esports", SPORT_CATEGORIES)

    def test_profile_validates(self):
        p=SportProfile("taekwondo","Taekwondo","combat_sports",["TKD"],["dobok","belt","pads"],["forms","kicks"])
        self.assertEqual(validate_profile(p)["sport_id"],"taekwondo")

    def test_recommendation_requires_explicit_opt_in(self):
        p=SportProfile("swimming","Swimming","aquatic_sports",[],["goggles"],["technique"])
        req=build_shop_request(p,"freestyle",consent=False)
        self.assertFalse(recommendation_policy(req)["allow_catalog_search"])

    def test_opt_in_passes_tags_and_catalog_guard(self):
        p=SportProfile("cycling","Cycling","cycling",[],["helmet"],["bike_fit"])
        req=build_shop_request(p,"road ride","helmet",locale="it",consent=True)
        policy=recommendation_policy(req)
        self.assertTrue(policy["allow_catalog_search"])
        self.assertTrue(policy["must_use_live_catalog"])
        self.assertEqual(policy["locale"],"it")

    def test_invalid_category_rejected(self):
        p=SportProfile("x","x","invalid",[],[],[])
        with self.assertRaises(ValueError): validate_profile(p)

if __name__=="__main__": unittest.main()
