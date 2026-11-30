"""RC431: River Tools capability registry with explicit safety policy."""
from dataclasses import dataclass
@dataclass(frozen=True)
class Capability:
 name:str
 description:str
 requires_confirmation:bool
 external_effect:bool
@dataclass(frozen=True)
class ToolDecision:
 allowed:bool
 requires_confirmation:bool
 reason:str
REGISTRY={
 "read_status":Capability("read_status","Read local runtime status",False,False),
 "search_memory":Capability("search_memory","Search owner-scoped memory",False,False),
 "save_memory":Capability("save_memory","Store owner-scoped memory",False,False),
 "network_request":Capability("network_request","Access external network",True,True),
 "shell":Capability("shell","Execute shell commands",True,True),
 "deploy":Capability("deploy","Deploy or change hosted environment",True,True),
 "payment":Capability("payment","Initiate financial transaction",True,True),
}
def decide(name,approved=False,allowlist=()):
 cap=REGISTRY.get(name)
 if not cap:return ToolDecision(False,False,"unknown capability")
 if name not in allowlist:return ToolDecision(False,cap.requires_confirmation,"capability not allowlisted")
 if cap.requires_confirmation and not approved:return ToolDecision(False,True,"explicit approval required")
 return ToolDecision(True,cap.requires_confirmation,"allowlisted capability policy satisfied")
