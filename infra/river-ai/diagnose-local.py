#!/usr/bin/env python3
"""Safe, local RiverSSAI configuration diagnostics; never prints secret values."""
import base64, os, sys
from pathlib import Path
def main():
    print("RiverSSAI local diagnostics\n--------------------------")
    ok=True
    if sys.version_info < (3,11): print("[FAIL] Python 3.11+ required"); ok=False
    else: print("[OK] Python version",sys.version.split()[0])
    for name in ("RIVERSSAI_JWT_KEY_B64","RIVERSSAI_JWT_ISSUER","RIVERSSAI_JWT_AUDIENCE"):
        present=bool(os.environ.get(name)); print(f"[{'OK' if present else 'MISSING'}] {name}: {'configured' if present else 'not set'}"); ok &= present
    key=os.environ.get("RIVERSSAI_JWT_KEY_B64","")
    if key:
        try:
            decoded=base64.b64decode(key,validate=True)
            if len(decoded)>=32: print("[OK] key valid (value hidden)")
            else: print("[FAIL] key shorter than 32 bytes"); ok=False
        except Exception: print("[FAIL] invalid base64 key"); ok=False
    host=os.environ.get("RIVERSSAI_HOST","127.0.0.1")
    if host in {"127.0.0.1","localhost"}: print("[OK] loopback host:",host)
    else: print("[FAIL] non-loopback host"); ok=False
    try:
        port=int(os.environ.get("RIVERSSAI_PORT","8765"))
        if 0<=port<=65535: print("[OK] port:",port)
        else: raise ValueError
    except ValueError: print("[FAIL] invalid port"); ok=False
    db=Path(os.environ.get("RIVERSSAI_DB","./var/riverssai.sqlite3")).expanduser()
    print("[INFO] database path:",db.resolve())
    print("[INFO] worker token:", "configured (hidden)" if os.environ.get("RIVERSSAI_WORKER_TOKEN") else "absent; worker idle")
    print("\n"+("READY FOR LAUNCH checks passed" if ok else "CONFIGURATION INCOMPLETE"))
    return 0 if ok else 1
if __name__=="__main__": raise SystemExit(main())
