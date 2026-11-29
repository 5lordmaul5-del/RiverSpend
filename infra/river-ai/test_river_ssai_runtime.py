import unittest
from river_ssai_runtime import ALLOWED, LocalNoCostPolicy


class LocalNoCostPolicyTests(unittest.TestCase):
    def setUp(self):
        self.policy = LocalNoCostPolicy()
        self.sha = "a" * 64

    def test_exact_allowlist(self):
        self.assertEqual(ALLOWED, frozenset({"echo","json_validate","metrics_report"}))

    def test_intake_bounds_and_capability_denial(self):
        self.assertTrue(self.policy("user-1","echo","bounded",{}))
        self.assertFalse(self.policy("user-1","unrestricted_shell","no",{}))
        self.assertFalse(self.policy("","echo","bounded",{}))
        self.assertFalse(self.policy("user-1","echo","bounded",[]))

    def test_worker_authorization_envelope(self):
        auth=self.policy.authorize("echo","user-1",worker_subject="worker-1",
            payload_sha256=self.sha,idempotency_key="task-1",attempt=1)
        self.assertEqual(auth["kind"],"echo")
        self.assertIsNone(self.policy.authorize("unrestricted_shell","user-1"))
        self.assertIsNone(self.policy.authorize("echo","user-1",worker_subject="worker-1",
            payload_sha256="bad",idempotency_key="task-1",attempt=1))

    def test_no_cost_settlement_contract(self):
        self.assertTrue(self.policy.finish({},True))
        self.assertFalse(self.policy.finish({},False))
        self.assertTrue(self.policy.refund({}))
        self.assertFalse(self.policy.finish(None,True))
        self.assertFalse(self.policy.refund(None))


if __name__=="__main__":
    unittest.main()
