#!/usr/bin/env python3
"""Safe local Nova/RiverSSAI diagnostic; never prints credentials or request bodies."""
import os, json, urllib.request, urllib.error, socket, sys
from urllib.parse import urlparse

def check(label, url, timeout=3):
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            data=r.read(4096)
            print(f"[OK] {label}: HTTP {r.status}")
            return data
    except Exception as e:
        print(f"[FAIL] {label}: {type(e).__name__}")
        return None

model_url=os.environ.get("RIVERSSAI_MODEL_URL","http://127.0.0.1:8081").rstrip("/")
backend=os.environ.get("RIVERSSAI_MODEL_BACKEND","llama.cpp")
runtime=os.environ.get("RIVERSSAI_LOCAL_URL","http://127.0.0.1:8765").rstrip("/")
for label, endpoint in (("model", model_url), ("runtime", runtime)):
    parsed=urlparse(endpoint)
    if parsed.scheme != "http" or parsed.hostname not in {"127.0.0.1","localhost","::1"}:
        raise SystemExit(f"Refusing non-loopback {label} endpoint.")

print("Nova local diagnostic (safe; credentials omitted)")
print("Backend:",backend)
print("Model endpoint:",model_url)
print("Runtime endpoint:",runtime)
if backend=="llama.cpp":
    raw=check("llama.cpp models",model_url+"/v1/models")
    if raw:
        try:
            data=json.loads(raw); ids=[x.get("id","") for x in data.get("data",[]) if isinstance(x,dict)]
            print("Available model IDs:",", ".join(ids) if ids else "(none)")
        except Exception: print("[WARN] Model list response not valid JSON")
elif backend=="ollama":
    raw=check("Ollama tags",model_url+"/api/tags")
    if raw:
        try:
            data=json.loads(raw); names=[x.get("name","") for x in data.get("models",[]) if isinstance(x,dict)]
            print("Available models:",", ".join(names) if names else "(none)")
        except Exception: print("[WARN] Tags response not valid JSON")
else:
    print("[WARN] unsupported backend value")
health=check("RiverSSAI health",runtime+"/v1/health")
if health is None:
    print("[INFO] Runtime health is unavailable before startup; this is expected when Nova is not yet running.")
print("Diagnostic complete. This script does not issue inference requests or expose tokens.")
