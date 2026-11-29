import os
import tempfile
import unittest

from rc181_payload_ledger import PayloadPersistentTaskLedger
from rc183_integrated_worker import WorkerCore
from rc161_worker_executor import RC161SupervisorExecutor
from river_ssai_runtime import LocalNoCostPolicy


def verify_worker(token):
    if token == "worker-token":
        return {"subject":"worker-1","capabilities":["echo"]}
    return None


class RC412RestartPersistenceTests(unittest.TestCase):
    def test_completed_owner_scoped_result_survives_component_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=os.path.join(tmp,"tasks.sqlite")
            ledger=PayloadPersistentTaskLedger(path,queue_limit=10,lease_seconds=30)
            task_id=ledger.enqueue("echo","bounded restart probe","user-1",
                {"text":"persisted"},request_key="restart-1")
            core=WorkerCore(ledger,path,verify_worker,LocalNoCostPolicy(),
                RC161SupervisorExecutor())
            result=core.run_once("worker-token")
            self.assertEqual(result["status"],"completed")

            # Reconstruct ledger and worker from the same durable SQLite file.
            ledger2=PayloadPersistentTaskLedger(path,queue_limit=10,lease_seconds=30)
            core2=WorkerCore(ledger2,path,verify_worker,LocalNoCostPolicy(),
                RC161SupervisorExecutor())
            persisted=core2.get_result(task_id,"user-1")
            self.assertEqual(persisted["result"],{"echo":{"text":"persisted"}})
            self.assertIsNone(core2.get_result(task_id,"another-user"))


if __name__=="__main__":
    unittest.main()
