"""RC430: video intake metadata contract for River Video (no model invoked)."""
from __future__ import annotations
import base64,binascii,hashlib
MAX_BYTES=50*1024*1024
class VideoInputError(ValueError): pass
def _decode(data):
 if isinstance(data,bytes): return data
 if not isinstance(data,str): raise VideoInputError("video must be bytes or base64 text")
 raw=data.strip()
 if raw.startswith("data:"):
  head,sep,raw=raw.partition(",")
  if not sep or ";base64" not in head.lower(): raise VideoInputError("invalid data URI")
 try:return base64.b64decode(raw,validate=True)
 except (binascii.Error,ValueError):raise VideoInputError("invalid base64")
def detect_mime(blob):
 if len(blob)>=12 and blob[4:8]==b"ftyp":return "video/mp4"
 if blob.startswith(bytes([26,69,223,163])):return "video/webm"
 if blob.startswith(b"RIFF") and len(blob)>=12 and blob[8:12]==b"AVI ":return "video/avi"
 return None
def intake(data):
 blob=_decode(data)
 if not blob:raise VideoInputError("empty video")
 if len(blob)>MAX_BYTES:raise VideoInputError("video exceeds 50 MiB limit")
 mime=detect_mime(blob)
 if not mime:raise VideoInputError("unsupported or unrecognized video format")
 return {"mime":mime,"size":len(blob),"sha256":hashlib.sha256(blob).hexdigest(),"data":blob}
def make_request(video,task="summarize",sampling="keyframes"):
 item=intake(video)
 if task not in ("summarize","describe","inspect"):raise VideoInputError("unsupported task")
 if sampling not in ("keyframes","uniform"):raise VideoInputError("unsupported sampling")
 return {"version":"v1","task":task,"sampling":sampling,"mime":item["mime"],"sha256":item["sha256"],"video":base64.b64encode(item["data"]).decode("ascii")}
