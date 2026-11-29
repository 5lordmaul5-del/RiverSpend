import base64, hashlib, hmac, json, os, tempfile, unittest
from rc181_payload_ledger import PayloadPersistentTaskLedger
from rc181_authenticated_intake import AuthenticatedTaskIntake
from rc183_integrated_worker import WorkerCore
from rc161_worker_executor import RC161SupervisorExecutor
from river_ssai_jwt import HS256JWTVerifier
from river_ssai_runtime import LocalNoCostPolicy, ALLOWED

KEY=b"rc412-test-key-not-for-real-use-1234567890"
ISS="rc412-test"
AUD="rc412-local"
def b64(x): return base64.urlsafe_b64encode(x).rstrip(b"=").decode()
def token(subject, use, caps=None):
    now=1700000000
    header=b64(json.dumps({"alg":"HS256","typ":"JWT"},separators=(",",":"),sort_keys=True).encode())
    claims={"iss":ISS,"aud":AUD,"sub":subject,"iat":now,"exp":now+60,"token_use":use}
    if caps is not None: claims["capabilities"]=caps
    payload=b64(json.dumps(claims,separators=(",",":"),sort_keys=True).encode())
    message=header+"."+payload
    return message+"."+b64(hmac.new(KEY,message.encode(),hashlib.sha256).digest())

class RC412RestartTests(unittest.TestCase):
    def test_queue_process_restart_persistence_and_idempotent_replay(self):
        with tempfile.TemporaryDirectory() as tmp:
            db=os.path.join(tmp,"runtime.sqlite3")
            verifier=HS256JWTVerifier(KEY,ISS,AUD,clock=lambda:1700000000)
            policy=LocalNoCostPolicy()
            user=token("test-user","user")
            worker_token=token("worker","worker",["echo"])
            def assemble():
                ledger=PayloadPersistentTaskLedger(db,queue_limit=10,lease_seconds=10)
                intake=AuthenticatedTaskIntake(ledger,verifier.verify_user,policy)
                worker=WorkerCore(ledger,db,verifier.verify_worker,policy,RC161SupervisorExecutor(),max_attempts=3)
                return ledger,intake,worker
            ledger,intake,worker=assemble()
            first=intake.submit(user,"echo","restart test",{"text":"persist me"},"key-1")
            self.assertEqual(first["status"],"accepted")
            completed=worker.run_once(worker_token)
            self.assertEqual(completed["status"],"completed")
            result=worker.get_result(first["task_id"],"test-user")
            self.assertIsNotNone(result)
            # Reconstruct all runtime components against the same persisted DB.
            ledger2,intake2,worker2=assemble()
            replay=intake2.submit(user,"echo","restart test",{"text":"persist me"},"key-1")
            self.assertEqual(replay["status"],"replayed")
            self.assertEqual(replay["task_id"],first["task_id"])
            self.assertEqual(worker2.run_once(worker_token)["status"],"idle")
            self.assertEqual(worker2.get_result(first["task_id"],"test-user"),result)
            self.assertFalse(policy.authorize("shell", "test-user"))
            self.assertEqual(ALLOWED,frozenset({"echo","json_validate","metrics_report"}))

if __name__=="__main__":
    unittest.main()
