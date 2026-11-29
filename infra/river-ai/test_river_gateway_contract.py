import unittest

from river_gateway_contract import (
    ContractError,
    parse_ask_request,
    serialize_ask_response,
)


class GatewayContractTests(unittest.TestCase):
    def test_valid_request_trims_fields(self):
        parsed = parse_ask_request({"message": "  hello  ", "conversation_id": " c1 "})
        self.assertEqual(parsed.message, "hello")
        self.assertEqual(parsed.conversation_id, "c1")

    def test_missing_empty_or_non_string_message_rejected(self):
        for payload in ({}, {"message": ""}, {"message": "  "}, {"message": 7}, None):
            with self.subTest(payload=payload):
                with self.assertRaises(ContractError):
                    parse_ask_request(payload)

    def test_message_limit_enforced(self):
        with self.assertRaises(ContractError):
            parse_ask_request({"message": "x" * 4001})

    def test_conversation_id_validation(self):
        with self.assertRaises(ContractError):
            parse_ask_request({"message": "ok", "conversation_id": ""})
        with self.assertRaises(ContractError):
            parse_ask_request({"message": "ok", "conversation_id": 123})

    def test_response_contract(self):
        self.assertEqual(
            serialize_ask_response("answer", "conv", "req"),
            {"answer": "answer", "conversation_id": "conv", "request_id": "req"},
        )

    def test_invalid_response_rejected(self):
        with self.assertRaises(ContractError):
            serialize_ask_response("", "conv", "req")
        with self.assertRaises(ContractError):
            serialize_ask_response("answer", "", "req")


if __name__ == "__main__":
    unittest.main()
