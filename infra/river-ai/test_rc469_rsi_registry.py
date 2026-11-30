"""Offline tests for RC469 RSI capability registry."""
import json
from pathlib import Path
import unittest

REGISTRY = Path(__file__).with_name("contracts") / "RC469-rsi-capability-registry.json"

class RegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(REGISTRY.read_text(encoding="utf-8"))

    def test_registered_modules_and_unique_ids(self):
        modules = self.data["modules"]
        ids = [m["id"] for m in modules]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertTrue({"source_review", "scenario_analysis", "geo_context",
                        "logistics_resilience", "training_review"}.issubset(set(ids)))

    def test_no_side_effects(self):
        self.assertTrue(all(m["side_effects"] is False for m in self.data["modules"]))

    def test_exclusions_present(self):
        excluded = set(self.data["excluded_capabilities"])
        self.assertTrue({"target_selection", "lethal_action", "offensive_operations",
                        "autonomous_weapon_control"}.issubset(excluded))

    def test_scope_and_outputs_are_declared(self):
        for module in self.data["modules"]:
            self.assertTrue(module["input_scope"])
            self.assertTrue(module["output"])

if __name__ == "__main__":
    unittest.main()
