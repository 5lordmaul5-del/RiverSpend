import tempfile,unittest
from rc476_runner import Runner
class TestRC476(unittest.TestCase):
 def test_create_idempotent_and_run(self):
  with tempfile.TemporaryDirectory() as d:
   r=Runner(d); a=r.create("job1","echo",{"x":1}); b=r.create("job1","echo",{"x":1})
   self.assertEqual(a["payload_hash"],b["payload_hash"]); out=r.run("job1")
   self.assertEqual(out["status"],"completed"); self.assertEqual(out["result"],{"echo":{"x":1}})
   self.assertEqual(out["attempts"],1)
 def test_conflicting_id_and_unlisted_handler_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   r=Runner(d); r.create("job","echo",1)
   with self.assertRaises(ValueError): r.create("job","echo",2)
   with self.assertRaises(ValueError): r.create("evil","shell",{"cmd":"rm"})
 def test_failure_retry(self):
  with tempfile.TemporaryDirectory() as d:
   r=Runner(d); r.create("job","validate_nonempty",{})
   j=r.run("job"); self.assertEqual(j["status"],"failed")
   j=r.retry("job"); self.assertEqual(j["status"],"queued")
   j=r.run("job"); self.assertEqual(j["status"],"failed"); self.assertEqual(j["attempts"],2)
 def test_state_and_lock_guards(self):
  with tempfile.TemporaryDirectory() as d:
   r=Runner(d); j=r.create("job","echo","ok")
   with self.assertRaises(ValueError): r.transition(j,"completed")
   r.lock.parent.mkdir(parents=True,exist_ok=True); r.lock.write_text("lock")
   with self.assertRaises(RuntimeError): r.run("job")
 def test_audit(self):
  with tempfile.TemporaryDirectory() as d:
   r=Runner(d); r.create("j","echo","x"); r.run("j")
   self.assertTrue(any(e["event"]=="state_transition" for e in r.audit()))
if __name__=="__main__": unittest.main()
