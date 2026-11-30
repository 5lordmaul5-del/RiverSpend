"""Offline contract checks for RC467/RC468; no external services or user data."""
import json
from pathlib import Path
import unittest

SCHEMA = Path(__file__).with_name("contracts") / "RC467-ecosystem-request.schema.json"


class EcosystemContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.schema = json.loads(SCHEMA.read_text(encoding="utf-8"))

    def test_contract_is_closed_and_has_required_fields(self):
        self.assertFalse(self.schema["properties"] is None)
        self.assertFalse(self.schema["additionalProperties"])
        self.assertEqual(set(self.schema["required"]), {
            "module", "action", "request_id", "consent", "mode"
        })

    def test_allowlists_include_rsi_and_ultron(self):
        modules = self.schema["properties"]["module"]["enum"]
        self.assertEqual(modules, [
            "signals", "shop", "delivery", "fidelity", "video", "games",
            "cloud", "intelligence", "operations", "geo_intelligence",
            "logistics", "training", "ultron", "other"
        ])
        self.assertEqual(self.schema["properties"]["mode"]["enum"],
            ["read_only", "suggestion"])

    def test_contract_does_not_accept_content_or_plaintext_fields(self):
        for forbidden in ("body", "message", "plaintext", "attachment", "command"):
            self.assertNotIn(forbidden, self.schema["properties"])

    def test_metadata_is_bounded(self):
        self.assertEqual(self.schema["properties"]["metadata"]["type"], "object")
        self.assertEqual(self.schema["properties"]["metadata"]["maxProperties"], 20)


if __name__ == "__main__":
    unittest.main()
