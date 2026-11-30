#!/data/data/com.termux/files/usr/bin/bash
# RC422 Android/Termux preflight for RiverSSAI. Read-only diagnostics.
set -u
echo "=== RiverSSAI Android preflight ==="
echo "Date: $(date)"
echo "Termux prefix: ${PREFIX:-unknown}"
echo "Architecture: $(uname -m)"
echo "Kernel: $(uname -r)"
echo
if command -v python3 >/dev/null 2>&1; then
 python3 - <<'PY'
import os,sys
print("Python:",sys.version.split()[0])
try:
 with open("/proc/meminfo") as f:
  m={x.split(":")[0]:x.split()[1] for x in f if x.startswith(("MemTotal:","MemAvailable:"))}
 print("RAM:",m)
except Exception as e: print("RAM: unavailable",e)
PY
else echo "Python3: MISSING"; fi
echo
echo "Disk space:"
df -h "${HOME:-/}" 2>/dev/null || true
echo
for cmd in git curl ollama llama-server; do
 if command -v "$cmd" >/dev/null 2>&1; then echo "$cmd: found ($(command -v "$cmd"))"; else echo "$cmd: not found"; fi
done
echo
echo "Local model/runtime endpoint probes (loopback only):"
python3 - <<'PY'
import urllib.request
for url in ("http://127.0.0.1:11434/api/tags","http://127.0.0.1:8080/v1/models","http://127.0.0.1:8081/v1/models","http://127.0.0.1:8765/v1/health"):
 try:
  with urllib.request.urlopen(url,timeout=1) as r: print(url,"=>",r.status)
 except Exception as e: print(url,"=> unavailable")
PY
echo
echo "Preflight complete. No installs, model downloads, credentials, or configuration changes were performed."
