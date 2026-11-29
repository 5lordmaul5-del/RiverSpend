#!/usr/bin/env python3
"""RC419: non-invasive local RiverSSAI readiness diagnostic."""
from __future__ import annotations
import json, os, urllib.request, urllib.error, sys

def probe(url, timeout=3):
    try:
        req=urllib.request.Request(url,headers={"Accept":"application/json"})
        with urllib.request.urlopen(req,timeout=timeout) as r:
            return r.status,json.loads(r.read())
    except Exception as e:
        return None,{"error":type(e).__name__}

def main():
    model_url=os.environ.get("RIVERSSAI_MODEL_URL","http://127.0.0.1:11434").rstrip("/")
    model=os.environ.get("RIVERSSAI_MODEL","qwen2.5:3b")
    runtime=os.environ.get("RIVERSSAI_URL","http://127.0.0.1:8765").rstrip("/")
    checks=[]
    code,data=probe(runtime+"/v1/health")
    checks.append({"name":"RiverSSAI runtime","ok":code==200,"detail":data if code==200 else "not reachable"})
    code,data=probe(model_url+"/api/tags")
    models=[]
    if code==200 and isinstance(data,dict):
        models=[x.get("name","") for x in data.get("models",[]) if isinstance(x,dict)]
    present=any(m==model or m.startswith(model+":") for m in models)
    checks.append({"name":"Ollama endpoint","ok":code==200,"detail":"reachable" if code==200 else "not reachable"})
    checks.append({"name":"Configured model","ok":present,"detail":model+(" present" if present else " not found")})
    print(json.dumps({"ready":all(x["ok"] for x in checks),"checks":checks,"model":model},indent=2))
    return 0 if all(x["ok"] for x in checks) else 1
if __name__=="__main__":
    sys.exit(main())
