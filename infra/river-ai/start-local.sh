#!/usr/bin/env bash
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
python3 - <<'PY'
import os, sys, base64
if sys.version_info < (3,11):
    raise SystemExit("RiverSSAI requires Python 3.11+.")
required=("RIVERSSAI_JWT_KEY_B64","RIVERSSAI_JWT_ISSUER","RIVERSSAI_JWT_AUDIENCE")
missing=[name for name in required if not os.environ.get(name)]
if missing:
    print("Configuration incomplete. Missing: "+", ".join(missing), file=sys.stderr)
    print("Configure these variables with your trusted JWT issuer; do not paste secrets into Git.", file=sys.stderr)
    raise SystemExit(2)
try:
    key=base64.b64decode(os.environ["RIVERSSAI_JWT_KEY_B64"],validate=True)
except Exception:
    raise SystemExit("RIVERSSAI_JWT_KEY_B64 is not valid base64.")
if len(key)<32:
    raise SystemExit("Decoded JWT key must be at least 32 bytes.")
host=os.environ.get("RIVERSSAI_HOST","127.0.0.1")
if host not in ("127.0.0.1","localhost"):
    raise SystemExit("Refusing non-loopback host.")
PY
# Detect an already-bound runtime port before Python reports a confusing traceback.
python3 - <<'PY'
import os, socket, sys
host=os.environ.get("RIVERSSAI_HOST","127.0.0.1")
port=int(os.environ.get("RIVERSSAI_PORT","8765"))
s=socket.socket()
try:
    s.settimeout(1.0)
    result=s.connect_ex((host,port))
finally:
    s.close()
if result == 0:
    print(f"RiverSSAI port {port} is already in use on {host}.")
    print("A runtime (or another service) may already be running.")
    print("Check it with: curl -s http://127.0.0.1:"+str(port)+"/v1/health")
    print("Do not launch a second runtime; inspect/stop the existing process first.")
    raise SystemExit(3)
PY
python3 -m py_compile river_ssai_runtime.py rc181_payload_ledger.py rc181_authenticated_intake.py rc183_integrated_worker.py rc161_worker_executor.py river_ssai_jwt.py river_ssai_local_service.py
exec python3 river_ssai_runtime.py
