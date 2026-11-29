"""RC435 River Language Core: language preferences and localization envelope."""
from dataclasses import dataclass
import re

SUPPORTED = {"en","it","fr","de","es","pt","nl","pl","ru","uk","zh","ja","ko","ar","hi","tr","sv","no","da","fi","cs","el","he","id","vi","th","ro","hu","bg","hr","sk","sl","sr","fa","bn","ta","ms"}
DEFAULT = "en"

def normalize_language(value):
    if not isinstance(value, str) or not value.strip():
        return DEFAULT
    value = value.strip().replace("_","-").lower()
    primary=value.split("-")[0]
    return primary if primary in SUPPORTED else DEFAULT

def resolve_language(preferred=None, detected=None, fallback=DEFAULT):
    for value in (preferred, detected, fallback):
        if isinstance(value,str) and value.strip():
            norm=normalize_language(value)
            if norm != DEFAULT or value.strip().lower().startswith("en"):
                return norm
    return DEFAULT

@dataclass(frozen=True)
class LanguageContext:
    preferred: str = DEFAULT
    detected: str = DEFAULT
    output: str = DEFAULT
    auto_detect: bool = True

    def __post_init__(self):
        object.__setattr__(self,"preferred",normalize_language(self.preferred))
        object.__setattr__(self,"detected",normalize_language(self.detected))
        object.__setattr__(self,"output",normalize_language(self.output))

    def envelope(self):
        return {"language":{"preferred":self.preferred,"detected":self.detected,
            "output":self.output,"auto_detect":bool(self.auto_detect)}}

def language_context(preferred=None, detected=None, output=None, auto_detect=True):
    detected=normalize_language(detected)
    preferred=normalize_language(preferred)
    output=normalize_language(output or preferred or detected)
    return LanguageContext(preferred,detected,output,auto_detect).envelope()

def validate_language_context(envelope):
    if not isinstance(envelope,dict) or not isinstance(envelope.get("language"),dict):
        raise ValueError("language context envelope required")
    l=envelope["language"]
    for key in ("preferred","detected","output"):
        if key not in l or normalize_language(l[key]) != l[key]:
            raise ValueError("invalid language field: "+key)
    if not isinstance(l.get("auto_detect",True),bool):
        raise ValueError("auto_detect must be boolean")
    return True
