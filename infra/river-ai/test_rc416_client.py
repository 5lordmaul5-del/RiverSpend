import json, unittest
class ClientUnitTests(unittest.TestCase):
    def test_payload_serialization_roundtrip(self):
        payload={"message":"RiverSSAI client","nested":{"ok":True}}
        encoded=json.dumps(payload,separators=(",",":"))
        self.assertEqual(json.loads(encoded),payload)
    def test_json_array_is_not_payload_object(self):
        self.assertNotIsInstance(json.loads("[1,2]"),dict)
if __name__=="__main__": unittest.main()
