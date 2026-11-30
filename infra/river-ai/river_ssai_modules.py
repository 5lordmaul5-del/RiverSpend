"""Machine-readable RiverSSAI module map (contracts, not implementation claims)."""
from __future__ import annotations

MODULES = {
    "river_brain": {"purpose": "model routing and orchestration", "status": "prototype", "depends_on": []},
    "river_vision": {"purpose": "image understanding pipeline", "status": "planned", "depends_on": ["river_brain", "river_api", "river_fortress"]},
    "river_video": {"purpose": "video analysis pipeline", "status": "planned", "depends_on": ["river_vision", "river_voice", "river_tools", "river_api"]},
    "river_voice": {"purpose": "speech input and synthesis", "status": "planned", "depends_on": ["river_brain", "river_api", "river_fortress"]},
    "river_memory": {"purpose": "persistent user-scoped memory", "status": "prototype", "depends_on": ["river_api", "river_fortress"]},
    "river_tools": {"purpose": "allowlisted execution and workflows", "status": "prototype", "depends_on": ["river_fortress"]},
    "river_api": {"purpose": "versioned application interface", "status": "prototype", "depends_on": ["river_fortress"]},
    "river_cloud": {"purpose": "infrastructure and deployment", "status": "prototype", "depends_on": ["river_api", "river_fortress"]},
    "river_fortress": {"purpose": "identity, authorization and security", "status": "prototype", "depends_on": []},
}

def validate_registry():
    if not MODULES or any(not key or not isinstance(value, dict) for key, value in MODULES.items()):
        raise ValueError("registry invalid")
    for module, spec in MODULES.items():
        if set(spec) != {"purpose", "status", "depends_on"}:
            raise ValueError(f"module contract invalid: {module}")
        if any(dep not in MODULES for dep in spec["depends_on"]):
            raise ValueError(f"dependency unknown: {module}")
    return True
