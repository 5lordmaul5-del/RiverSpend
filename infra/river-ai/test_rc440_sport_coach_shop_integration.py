"""RC440 — sport coaching to optional shop-link integration smoke tests.

Checks the boundary between lesson context and optional catalog search without
pretending that the downstream live shop/catalog is connected.
"""
import unittest
from river_sport_connect import SportProfile, build_shop_request, recommendation_policy

class SportCoachShopIntegrationTests(unittest.TestCase):
    def test_lesson_activity_context_can_be_mapped_to_shop_request(self):
        profile = SportProfile(
            sport_id="taekwondo", display_name="Taekwondo", category="combat_sports",
            aliases=["TKD"], equipment_tags=["dobok", "protective-gear"],
            training_topics=["forms", "footwork", "kicks"], languages=["it", "ko", "en"],
        )
        request = build_shop_request(profile, activity="Dollyo Chagi", query="training safety", locale="it", consent=False)
        policy = recommendation_policy(request)
        self.assertEqual(policy["sport_id"], "taekwondo")
        self.assertEqual(policy["activity"], "Dollyo Chagi")
        self.assertFalse(policy["allow_catalog_search"])
        self.assertTrue(policy["must_not_invent_products_prices_or_stock"])

    def test_user_opt_in_is_required_before_shop_link(self):
        profile = SportProfile(
            sport_id="swimming", display_name="Swimming", category="aquatic_sports",
            aliases=[], equipment_tags=["goggles"], training_topics=["freestyle"],
        )
        no_consent = recommendation_policy(build_shop_request(profile, "freestyle", consent=False))
        consent = recommendation_policy(build_shop_request(profile, "freestyle", consent=True))
        self.assertFalse(no_consent["allow_catalog_search"])
        self.assertTrue(consent["allow_catalog_search"])
        self.assertTrue(consent["must_use_live_catalog"])
        self.assertTrue(consent["must_exclude_unsafe_or_inappropriate_items"])

    def test_activity_is_required(self):
        profile = SportProfile(
            sport_id="tennis", display_name="Tennis", category="racket_sports",
            aliases=[], equipment_tags=["racket"], training_topics=["serve"],
        )
        with self.assertRaises(ValueError):
            build_shop_request(profile, " ")

if __name__ == "__main__":
    unittest.main()
