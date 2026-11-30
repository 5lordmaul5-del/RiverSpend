"""RC429: safe River Voice audio intake and transcription request contract.
No speech model or transcription service is invoked by this module.
"""
from __future__ import annotations
import base64, binascii, hashlib

MAX_BYTES = 20 * 1024 * 1024
ALLOWED = {"audio/wav": "wav", "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/webm": "webm"}

class VoiceInputError(ValueError):
    pass

def _decode(data):
    if isinstance(data, bytes): return data
    if not isinstance(data, str): raise VoiceInputError("audio must be bytes or base64 text")
    raw=data.strip()
    if raw.startswith("data:"):
        head, sep, raw=raw.partition(",")
        if not sep or ";base64" not in head.lower(): raise VoiceInputError("invalid data URI")
    try: return base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError): raise VoiceInputError("invalid base64")

def detect_mime(blob):
    if len(blob)>=12 and blob[:4]==b"RIFF" and blob[8:12]==b"WAVE": return "audio/wav"
    if blob.startswith(b"ID3") or (len(blob)>=2 and blob[0]==0xff and (blob[1]&0xe0)==0xe0): return "audio/mpeg"
    if blob.startswith(b"OggS"): return "audio/ogg"
    if blob.startswith(bytes([26,69,223,163])): return "audio/webm"
    return None

def intake(data):
    blob=_decode(data)
    if not blob: raise VoiceInputError("empty audio")
    if len(blob)>MAX_BYTES: raise VoiceInputError("audio exceeds 20 MiB limit")
    mime=detect_mime(blob)
    if mime not in ALLOWED: raise VoiceInputError("unsupported or unrecognized audio format")
    return {"mime":mime,"extension":ALLOWED[mime],"size":len(blob),"sha256":hashlib.sha256(blob).hexdigest(),"data":blob}

def make_request(audio, language=None, task="transcribe"):
    item=intake(audio)
    if task not in ("transcribe","translate"): raise VoiceInputError("unsupported task")
    if language is not None and (not isinstance(language,str) or not language.strip() or len(language)>64): raise VoiceInputError("invalid language")
    return {"version":"v1","task":task,"mime":item["mime"],"sha256":item["sha256"],"language":language.strip() if language else None,"audio":base64.b64encode(item["data"]).decode("ascii")}
