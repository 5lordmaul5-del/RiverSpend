"""RC433: River Encyclopedia knowledge-entry and source-quality foundation.
This is a metadata/index contract, not a populated encyclopedia or crawler.
"""
from dataclasses import dataclass,asdict
from datetime import datetime,timezone
import re
DOMAINS=("science","technology","history","geography","culture","medicine","law","economics","engineering","mathematics","environment","arts","languages","society","other")
@dataclass(frozen=True)
class KnowledgeEntry:
 id:str
 title:str
 domain:str
 summary:str
 content:str
 source_url:str
 source_name:str
 published_at:str|None
 accessed_at:str
 confidence:str
 review_required:bool
 tags:tuple[str,...]
def create_entry(title,domain,content,summary,source_url,source_name,published_at=None,tags=()):
 if not all(isinstance(x,str) and x.strip() for x in (title,domain,content,summary,source_url,source_name)):raise ValueError("required fields must be nonempty")
 if domain not in DOMAINS:raise ValueError("unknown domain")
 if not re.match(r"^https?://",source_url):raise ValueError("source URL must be HTTP(S)")
 if published_at is not None and not isinstance(published_at,str):raise ValueError("invalid publication date")
 now=datetime.now(timezone.utc).isoformat()
 # review flag is conservatively assigned for time-sensitive/health/legal content.
 review=domain in ("medicine","law","economics","technology","science")
 return KnowledgeEntry("rk-"+__import__("hashlib").sha256((title+source_url+content).encode()).hexdigest()[:20],title.strip(),domain,summary.strip(),content.strip(),source_url,source_name.strip(),published_at,now,"source-attributed",review,tuple(t.strip() for t in tags if isinstance(t,str) and t.strip()))
def export_entry(entry):return asdict(entry)
