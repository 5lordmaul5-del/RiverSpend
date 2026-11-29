import base64, hashlib, hmac, json, os, tempfile, unittest, subprocess, sys, time, socket, urllib.request, urllib.error, signal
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


    def test_actual_local_process_http_worker_and_shutdown(self):
        with tempfile.TemporaryDirectory() as tmp:
            db=os.path.join(tmp,"process.sqlite3")
            key=b"rc412-process-test-key-not-real-123456"
            issuer="rc412-process-test"
            audience="rc412-process-local"
            def live_token(subject,use,caps=None):
                now=int(time.time())
                head=b64(json.dumps({"alg":"HS256","typ":"JWT"},separators=(",",":"),sort_keys=True).encode())
                claims={"iss":issuer,"aud":audience,"sub":subject,"iat":now,"exp":now+300,"token_use":use}
                if caps is not None: claims["capabilities"]=caps
                payload=b64(json.dumps(claims,separators=(",",":"),sort_keys=True).encode())
                msg=head+"."+payload
                return msg+"."+b64(hmac.new(key,msg.encode(),hashlib.sha256).digest())
            user=live_token("process-user","user")
            worker=live_token("process-worker","worker",["echo"])
            with socket.socket() as s:
                s.bind(("127.0.0.1",0)); port=s.getsockname()[1]
            env=os.environ.copy()
            env.update({"RIVERSSAI_JWT_KEY_B64":base64.b64encode(key).decode(),
                "RIVERSSAI_JWT_ISSUER":issuer,"RIVERSSAI_JWT_AUDIENCE":audience,
                "RIVERSSAI_DB":db,"RIVERSSAI_HOST":"127.0.0.1","RIVERSSAI_PORT":str(port),
                "RIVERSSAI_WORKER_TOKEN":worker})
            proc=subprocess.Popen([sys.executable,"-u","river_ssai_runtime.py"],cwd=os.path.dirname(__file__),
                env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
            def request(path,method="GET",body=None,token_value=None):
                headers={"Content-Type":"application/json"}
                if token_value: headers["Authorization"]="Bearer "+token_value
                data=json.dumps(body).encode() if body is not None else None
                req=urllib.request.Request("http://127.0.0.1:"+str(port)+path,data=data,headers=headers,method=method)
                with urllib.request.urlopen(req,timeout=2) as resp:return resp.status,json.loads(resp.read())
            try:
                deadline=time.time()+8
                health=False
                while time.time()<deadline and proc.poll() is None:
                    try:
                        status,data=request("/v1/health")
                        health=status==200 and data.get("status")=="ok"
                        if health:break
                    except Exception:time.sleep(.15)
                self.assertTrue(health,"local process failed to reach HTTP health endpoint")
                status,accepted=request("/v1/tasks","POST",{"capability":"echo","summary":"process test","payload":{"text":"hello"},"request_key":"process-key"},user)
                self.assertEqual(status,201)
                task_id=accepted["task_id"]
                deadline=time.time()+8
                result=None
                while time.time()<deadline and proc.poll() is None:
                    try:
                        status,result=request("/v1/tasks/"+task_id+"/result",token_value=user)
                        if status==200:break
                    except urllib.error.HTTPError as e:
                        if e.code!=404:raise
                    except Exception: pass
                    time.sleep(.2)
                self.assertIsNotNone(result,"worker did not persist result within timeout")
                self.assertTrue(os.path.exists(db))
            finally:
                if proc.poll() is None:proc.send_signal(signal.SIGTERM)
                try:proc.wait(timeout=5)
                except subprocess.TimeoutExpired:proc.kill();proc.wait(timeout=3)
                output=proc.stdout.read() if proc.stdout else ""
            self.assertEqual(proc.returncode,0,output[-2000:])

if __name__=="__main__":
    unittest.main()
