"""RC425: owner-scoped SQLite memory component for River Brain."""
from __future__ import annotations
import sqlite3
from pathlib import Path

class RiverMemory:
    """Local persistent memory with strict owner filtering and bounded retrieval."""
    def __init__(self, path: str):
        if not isinstance(path,str) or not path.strip() or path == ":memory:":
            raise ValueError("file-backed database path required")
        self.path=str(Path(path).resolve())
        Path(self.path).parent.mkdir(parents=True,exist_ok=True)
        with self._db() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS river_memory(
                id INTEGER PRIMARY KEY, owner TEXT NOT NULL, content TEXT NOT NULL,
                tags TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL DEFAULT (unixepoch()),
                UNIQUE(owner,content))""")
            db.execute("CREATE INDEX IF NOT EXISTS river_memory_owner_id ON river_memory(owner,id)")
    def _db(self):
        db=sqlite3.connect(self.path,timeout=10)
        db.execute("PRAGMA busy_timeout=10000")
        return db
    @staticmethod
    def _owner(owner):
        if not isinstance(owner,str) or not owner.strip() or len(owner)>128:
            raise ValueError("invalid owner")
        return owner.strip()
    def save(self,owner,content,tags=""):
        owner=self._owner(owner)
        if not isinstance(content,str) or not content.strip() or len(content)>12000: raise ValueError("invalid content")
        if not isinstance(tags,str) or len(tags)>500: raise ValueError("invalid tags")
        with self._db() as db:
            db.execute("INSERT OR IGNORE INTO river_memory(owner,content,tags) VALUES(?,?,?)",(owner,content.strip(),tags.strip()))
            row=db.execute("SELECT id FROM river_memory WHERE owner=? AND content=?",(owner,content.strip())).fetchone()
            return row[0]
    def search(self,owner,query,limit=8):
        owner=self._owner(owner)
        if not isinstance(query,str) or len(query)>1000: raise ValueError("invalid query")
        limit=max(1,min(int(limit),20)); terms={t.lower() for t in query.split() if len(t)>2}
        with self._db() as db:
            rows=db.execute("SELECT id,content,tags,created FROM river_memory WHERE owner=? ORDER BY id DESC LIMIT 500",(owner,)).fetchall()
        ranked=[r for r in rows if sum(term in (r[1]+" "+r[2]).lower() for term in terms)>0]
        ranked.sort(key=lambda r:(sum(term in (r[1]+" "+r[2]).lower() for term in terms),r[3]),reverse=True)
        return [{"id":r[0],"content":r[1],"tags":r[2],"created":r[3]} for r in ranked[:limit]]
    def delete_owner(self,owner):
        owner=self._owner(owner)
        with self._db() as db: return db.execute("DELETE FROM river_memory WHERE owner=?",(owner,)).rowcount
    def export_owner(self,owner):
        owner=self._owner(owner)
        with self._db() as db:
            rows=db.execute("SELECT content,tags,created FROM river_memory WHERE owner=? ORDER BY id",(owner,)).fetchall()
        return [{"content":r[0],"tags":r[1],"created":r[2]} for r in rows]
