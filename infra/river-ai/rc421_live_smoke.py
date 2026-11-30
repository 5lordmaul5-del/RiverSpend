#!/usr/bin/env python3
"""RC421 real-runtime smoke test: health, model response, durable memory."""
from __future__ import annotations
import json, os, sys, time, urllib.request, urllib.error, urllib.parse
from urllib.parse import urlparse

BASE=os.environ.get("RIVERSSAI_URL","http://127.0.0.1:8765").rstrip("/")
TOKEN=os.environ.get("RIVERSSAI_LOCAL_USER_TOKEN")
parsed=urlparse(BASE)
if parsed.scheme != "http" or parsed.hostname not in {"127.0.0.1","localhost","::1"}:
    raise SystemExit("RIVERSSAI_URL must target a local loopback HTTP runtime.")
if not TOKEN:
    raise SystemExit("Missing RIVERSSAI_LOCAL_USER_TOKEN. Load .riverssai-dev.env first.")

def call(path,body=None,timeout=90):
    headers={"Accept":"application/json","Authorization":"Bearer "+TOKEN}
    data=None
    if body is not None:
        headers["Content-Type"]="application/json";data=json.dumps(body).encode()
    req=urllib.request.Request(BASE+path,data=data,headers=headers,method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req,timeout=timeout) as r:return r.status,json.loads(r.read())

try:
    status,health=call("/v1/health")
    if status!=200:raise RuntimeError("runtime health failed")
    print("[OK] runtime health")
    question="Reply briefly in Italian: Nova smoke test RC421."
    status,answer=call("/v1/ai/ask",{"question":question},timeout=120)
    if status!=200 or not isinstance(answer.get("answer"),str) or not answer["answer"].strip():
        raise RuntimeError("model response empty or invalid")
    print("[OK] live inference: "+answer.get("model","model")+" returned a response")
    marker="RC421 local memory verification "+str(int(time.time()))
    status,saved=call("/v1/ai/memory",{"content":marker,"tags":"smoke-test"},timeout=10)
    if status!=201 or saved.get("saved") is not True:raise RuntimeError("memory save failed")
    print("[OK] memory save")
    status,stored=call("/v1/ai/memory/search?q="+urllib.parse.quote(marker),timeout=10)
    if status!=200 or not any(marker == item.get("content") for item in stored.get("results",[])):
        raise RuntimeError("saved memory was not found through persistent memory search")
    print("[OK] exact memory retrieval verified from persistent store")
    status,recalled=call("/v1/ai/ask",{"question":"Recall this exact stored marker: "+marker},timeout=120)
    if status!=200 or not isinstance(recalled.get("answer"),str) or not recalled["answer"].strip():
        raise RuntimeError("second inference failed or returned an empty response")
    print("[OK] second inference completed after verified memory retrieval")
    print(json.dumps({"result":"smoke-test passed","model":answer.get("model")},ensure_ascii=False,indent=2))
except Exception as exc:
    print("[FAIL] "+type(exc).__name__+": "+str(exc),file=sys.stderr)
    sys.exit(1)
