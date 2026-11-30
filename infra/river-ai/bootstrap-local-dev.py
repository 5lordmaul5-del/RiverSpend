#!/usr/bin/env python3
"""Create a local-only RiverSSAI dev identity bundle. No network or external issuer."""
from __future__ import annotations
import base64, hashlib, hmac, json, os, secrets, time
from pathlib import Path

ROOT=Path(__file__).resolve().parent
OUT=ROOT / ".riverssai-dev.env"

def enc(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

def mint(key: bytes, issuer: str, audience: str, subject: str, use: str, caps=None):
    now=int(time.time())
    header={"alg":"HS256","typ":"JWT"}
    claims={"iss":issuer,"aud":audience,"sub":subject,"iat":now,"exp":now+3600,"token_use":use}
    if caps is not None: claims["capabilities"]=caps
    head=enc(json.dumps(header,separators=(",",":"),sort_keys=True).encode())
    payload=enc(json.dumps(claims,separators=(",",":"),sort_keys=True).encode())
    signed=head+"."+payload
    return signed+"."+enc(hmac.new(key,signed.encode(),hashlib.sha256).digest())

def main():
    key=secrets.token_bytes(32)
    issuer="riverssai-local-dev"
    audience="riverssai-loopback"
    user=mint(key,issuer,audience,"local-dev-user","user")
    worker=mint(key,issuer,audience,"local-dev-worker","worker",["echo","json_validate","metrics_report"])
    content="\n".join([
      "RIVERSSAI_JWT_KEY_B64="+base64.b64encode(key).decode(),
      "RIVERSSAI_JWT_ISSUER="+issuer,
      "RIVERSSAI_JWT_AUDIENCE="+audience,
      "RIVERSSAI_WORKER_TOKEN="+worker,
      "RIVERSSAI_LOCAL_USER_TOKEN="+user,
      "RIVERSSAI_HOST=127.0.0.1",
      "RIVERSSAI_PORT="+os.environ.get("RIVERSSAI_PORT","8765"),
      "RIVERSSAI_DB="+os.environ.get("RIVERSSAI_DB","./var/riverssai.sqlite3"),
      "RIVERSSAI_MODEL_BACKEND="+os.environ.get("RIVERSSAI_MODEL_BACKEND","llama.cpp"),
      "RIVERSSAI_MODEL_URL="+os.environ.get("RIVERSSAI_MODEL_URL","http://127.0.0.1:8081"),
      "RIVERSSAI_MODEL="+os.environ.get("RIVERSSAI_MODEL","qwen2.5:3b"),
      ""]) 
    fd=os.open(OUT,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
    with os.fdopen(fd,"w") as f: f.write(content)
    print("Created .riverssai-dev.env (permissions 0600).")
    print("Local-only synthetic identities; expires in 1 hour. No network calls.")
    print("Load it with: set -a; source .riverssai-dev.env; set +a")
    print("Never commit or share this file.")

if __name__=="__main__": main()
