"""RC428: safe image intake and analysis-request contract for River Vision.
No vision model is claimed or invoked in this foundation module.
"""
from __future__ import annotations
import base64, binascii, hashlib

MAX_BYTES=8*1024*1024
ALLOWED={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}
class VisionInputError(ValueError): pass

def _decode(data):
    if isinstance(data,bytes): return data
    if not isinstance(data,str): raise VisionInputError("image must be bytes or base64 text")
    raw=data.strip()
    if raw.startswith("data:"):
        head,sep,raw=raw.partition(",")
        if not sep or ";base64" not in head.lower(): raise VisionInputError("invalid data URI")
    try: return base64.b64decode(raw,validate=True)
    except (binascii.Error,ValueError): raise VisionInputError("invalid base64")

def detect_mime(blob):
    if blob.startswith(bytes([255,216,255])): return "image/jpeg"
    if blob.startswith(bytes([137,80,78,71,13,10,26,10])): return "image/png"
    if len(blob)>=12 and blob[:4]==b"RIFF" and blob[8:12]==b"WEBP": return "image/webp"
    return None

def intake(data, filename=None):
    blob=_decode(data)
    if not blob: raise VisionInputError("empty image")
    if len(blob)>MAX_BYTES: raise VisionInputError("image exceeds 8 MiB limit")
    mime=detect_mime(blob)
    if mime not in ALLOWED: raise VisionInputError("unsupported or unrecognized image format")
    return {"mime":mime,"extension":ALLOWED[mime],"size":len(blob),"sha256":hashlib.sha256(blob).hexdigest(),"data":blob}

def make_request(image,question="Describe this image."):
    item=intake(image)
    if not isinstance(question,str) or not question.strip() or len(question)>4000: raise VisionInputError("invalid question")
    return {"version":"v1","mime":item["mime"],"sha256":item["sha256"],"question":question.strip(),"image":base64.b64encode(item["data"]).decode("ascii")}
