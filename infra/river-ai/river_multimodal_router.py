"""RC432: deterministic multimodal routing contracts for RiverSSAI."""
from dataclasses import dataclass
@dataclass(frozen=True)
class Route:
 module:str
 action:str
 payload_key:str
def route_request(kind,action="analyze"):
 routes={"text":("brain","prompt"),"image":("vision","image"),"audio":("voice","audio"),"video":("video","video"),"memory":("memory","content"),"tool":("tools","capability")}
 if kind not in routes:raise ValueError("unsupported modality")
 module,key=routes[kind]
 if not isinstance(action,str) or not action.strip() or len(action)>64:raise ValueError("invalid action")
 return Route(module,action,key)
def build_envelope(kind,payload,action="analyze",owner=None,request_id=None):
 if payload is None:raise ValueError("payload required")
 r=route_request(kind,action)
 return {"version":"v1","module":r.module,"action":r.action,"payload_key":r.payload_key,"payload":payload,"owner":owner,"request_id":request_id}
