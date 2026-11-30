import json, os, shutil, socket, subprocess, tempfile, time, unittest, urllib.request, urllib.error, signal
from pathlib import Path
ROOT=Path(__file__).resolve().parent
class RunLocalLauncherTests(unittest.TestCase):
 def test_real_launcher_bootstrap_health_task_and_shutdown(self):
  with tempfile.TemporaryDirectory() as tmp:
   sandbox=Path(tmp)/"river-ai"; sandbox.mkdir()
   for item in ROOT.iterdir():
    if item.is_file() and (item.suffix in {".py",".sh"} or item.name=="RIVERSSAI-START-HERE.md"):\n     shutil.copy2(item,sandbox/item.name)\n     if item.suffix==".sh": (sandbox/item.name).chmod(0o755)
   with socket.socket() as s: s.bind(("127.0.0.1",0)); port=s.getsockname()[1]
   db=str(Path(tmp)/"isolated.sqlite3"); env=os.environ.copy(); env.update({"RIVERSSAI_PORT":str(port),"RIVERSSAI_DB":db})
   proc=subprocess.Popen(["bash","run-local.sh"],cwd=sandbox,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
   def request(path,method="GET",body=None,token=None):
    headers={"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    data=json.dumps(body).encode() if body is not None else None
    req=urllib.request.Request(f"http://127.0.0.1:{port}{path}",data=data,headers=headers,method=method)
    with urllib.request.urlopen(req,timeout=2) as resp:return resp.status,json.loads(resp.read())
   try:
    deadline=time.time()+12; health=False
    while time.time()<deadline and proc.poll() is None:
     try:
      status,data=request("/v1/health")
      if status==200 and data.get("status")=="ok": health=True;break
     except Exception:time.sleep(.2)
    self.assertTrue(health,"launcher failed to start health endpoint; process="+str(proc.poll())+"; output="+(proc.communicate(timeout=1)[0] if proc.poll() is not None else "still running"))
    envfile=sandbox/".riverssai-dev.env"; self.assertTrue(envfile.exists())
    self.assertEqual(envfile.stat().st_mode & 0o777,0o600)
    values=dict(line.split("=",1) for line in envfile.read_text().splitlines() if "=" in line)
    self.assertEqual(values["RIVERSSAI_PORT"],str(port)); self.assertEqual(values["RIVERSSAI_DB"],db)
    token=values["RIVERSSAI_LOCAL_USER_TOKEN"]
    status,accepted=request("/v1/tasks","POST",{"capability":"echo","summary":"launcher integration test","payload":{"text":"launcher works"},"request_key":"launcher-key"},token)
    self.assertEqual(status,201)
    deadline=time.time()+10; result=None
    while time.time()<deadline and proc.poll() is None:
     try:
      status,result=request("/v1/tasks/"+accepted["task_id"]+"/result",token=token)
      if status==200:break
     except urllib.error.HTTPError as e:
      if e.code!=404:raise
     except Exception:pass
     time.sleep(.2)
    self.assertIsNotNone(result,"synthetic task did not complete")
    self.assertTrue(Path(db).exists())
   finally:
    if proc.poll() is None:proc.send_signal(signal.SIGTERM)
    try:proc.wait(timeout=6)
    except subprocess.TimeoutExpired:proc.kill();proc.wait(timeout=3)
    output=proc.stdout.read() if proc.stdout else ""
   self.assertEqual(proc.returncode,0,output[-3000:])
if __name__=="__main__":unittest.main()
