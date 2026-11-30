"""Local AI adapter and durable keyword memory; no cloud/provider credentials."""
from __future__ import annotations
import json, os, sqlite3, urllib.request, urllib.error
from pathlib import Path
from contextlib import contextmanager

class LocalModelError(RuntimeError): pass

class LocalModel:
    """Local inference adapter supporting Ollama and llama.cpp OpenAI-compatible HTTP."""
    def __init__(self, base_url=None, model=None, timeout=60, backend=None):
        self.base_url=(base_url or os.environ.get("RIVERSSAI_MODEL_URL","http://127.0.0.1:11434")).rstrip("/")
        self.model=model or os.environ.get("RIVERSSAI_MODEL","qwen2.5:3b")
        inferred = "llama.cpp" if (self.base_url.rstrip("/").endswith("/v1") or ":8080" in self.base_url or ":8081" in self.base_url) else "ollama"
        self.backend=(backend or os.environ.get("RIVERSSAI_MODEL_BACKEND", inferred)).lower()
        if self.backend not in {"ollama","llama.cpp"}:
            raise ValueError("unsupported local model backend")
        self.timeout=timeout
    def generate(self,prompt,system=None):
        if not isinstance(prompt,str) or not prompt.strip() or len(prompt)>50000: raise ValueError("prompt invalid")
        if self.backend == "ollama":
            body={"model":self.model,"prompt":prompt,"stream":False}
            if system: body["system"]=system
            endpoint=self.base_url+"/api/generate"
        else:
            messages=[]
            if system: messages.append({"role":"system","content":system})
            messages.append({"role":"user","content":prompt})
            body={"model":self.model,"messages":messages,"stream":False}
            # Qwen3 defaults to a reasoning phase. On small local devices that phase
            # can consume the whole generation budget and leave message.content empty,
            # which RiverSSAI correctly rejects as an unusable answer. Ask Qwen3 for
            # direct/non-thinking output so the OpenAI-compatible content field is filled.
            if "qwen3" in self.model.lower():
                body["chat_template_kwargs"]={"enable_thinking":False}
                body["max_tokens"]=384
            endpoint=self.base_url+"/v1/chat/completions"
        req=urllib.request.Request(endpoint,data=json.dumps(body).encode(),headers={"Content-Type":"application/json"},method="POST")
        try:
            with urllib.request.urlopen(req,timeout=self.timeout) as resp: data=json.loads(resp.read())
        except (OSError,urllib.error.HTTPError,TimeoutError) as exc: raise LocalModelError("local model unavailable") from None
        if self.backend == "ollama":
            answer=data.get("response")
        else:
            choices=data.get("choices")
            answer=choices[0].get("message",{}).get("content") if isinstance(choices,list) and choices else None
        if not isinstance(answer,str) or not answer.strip(): raise LocalModelError("model returned empty response")
        return answer.strip()

class PersistentMemory:
    """SQLite memory with bounded entries and simple relevance scoring."""
    def __init__(self,path):
        if not isinstance(path,str) or not path or path==":memory:": raise ValueError("file-backed memory required")
        self.path=str(Path(path).resolve()); Path(self.path).parent.mkdir(parents=True,exist_ok=True)
        with self._db() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS memories(
                id INTEGER PRIMARY KEY, content TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '',
                created REAL NOT NULL DEFAULT (unixepoch()), UNIQUE(content))""")
            db.commit()
    @contextmanager
    def _db(self):
        db=sqlite3.connect(self.path,timeout=10)
        try:
            db.execute("PRAGMA busy_timeout=10000")
            yield db
        finally:
            db.close()
    def save(self,content,tags=""):
        if not isinstance(content,str) or not content.strip() or len(content)>12000: raise ValueError("memory content invalid")
        if not isinstance(tags,str) or len(tags)>500: raise ValueError("memory tags invalid")
        with self._db() as db:
            db.execute("INSERT OR IGNORE INTO memories(content,tags) VALUES(?,?)",(content.strip(),tags.strip()))
            row=db.execute("SELECT id FROM memories WHERE content=?",(content.strip(),)).fetchone()
            db.commit()
            return row[0]
    def search(self,query,limit=8):
        if not isinstance(query,str) or len(query)>1000: raise ValueError("query invalid")
        limit=max(1,min(int(limit),20))
        terms={t.lower() for t in query.split() if len(t)>2}
        with self._db() as db: rows=db.execute("SELECT id,content,tags,created FROM memories ORDER BY id DESC LIMIT 500").fetchall()
        def score(row):
            text=(row[1]+" "+row[2]).lower()
            return sum(term in text for term in terms)
        ranked=sorted((r for r in rows if score(r)>0),key=lambda r:(score(r),r[3]),reverse=True)
        return [{"id":r[0],"content":r[1],"tags":r[2],"created":r[3]} for r in ranked[:limit]]
    def context(self,query,limit=8):
        found=self.search(query,limit)
        return "\n".join("- "+x["content"] for x in found)

class LocalAI:
    """Combine local inference and persisted recall. No automatic tool execution."""
    def __init__(self,model,memory): self.model,self.memory=model,memory
    def ask(self,question,system=None):
        recalled=self.memory.context(question)
        prompt=("Relevant stored memories (may be empty):\n"+(recalled or "(none)")+
                "\n\nUser request:\n"+question)
        return self.model.generate(prompt,system=system)
