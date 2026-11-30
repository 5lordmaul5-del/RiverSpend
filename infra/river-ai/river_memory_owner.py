"""Owner-scoped persistent memory with CRUD, export and bounded retention."""
from __future__ import annotations
import sqlite3
import os
from pathlib import Path
from contextlib import contextmanager

class RiverMemory:
    """Persistent local memory; all operations and mutations are owner-scoped."""
    def __init__(self, path: str, retention_per_owner: int = 500):
        if not isinstance(path,str) or not path.strip() or path == ":memory:": raise ValueError("file-backed database path required")
        if type(retention_per_owner) is not int or retention_per_owner<1 or retention_per_owner>10000: raise ValueError("invalid retention")
        self.path=str(Path(path).resolve()); self.retention=retention_per_owner
        Path(self.path).parent.mkdir(parents=True,exist_ok=True)
        self._secure_file(self.path)
        # Tighten an existing database before opening it; newly created files are
        # tightened immediately after initialization. POSIX failures are surfaced.
        if os.name == "posix" and Path(self.path).exists():
            os.chmod(self.path, 0o600)
        with self._db() as db:
            db.execute("CREATE TABLE IF NOT EXISTS river_memory(id INTEGER PRIMARY KEY, owner TEXT NOT NULL, content TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL DEFAULT (unixepoch()), UNIQUE(owner,content))")
            db.execute("CREATE INDEX IF NOT EXISTS river_memory_owner_id ON river_memory(owner,id)")
            db.commit()
        self._secure_file(self.path)
    @staticmethod
    def _secure_file(path):
        # SQLite sidecars may be created during concurrent access; chmod the
        # primary file after initialization and fail rather than silently weaken
        # protection. POSIX only; other platforms retain native ACL behavior.
        if os.name == "posix" and Path(path).exists():
            os.chmod(path, 0o600)

    @contextmanager
    def _db(self):
        db=sqlite3.connect(self.path,timeout=10)
        try:
            db.execute("PRAGMA busy_timeout=10000")
            yield db
        finally:
            db.close()
    @staticmethod
    def _owner(owner):
        if not isinstance(owner,str) or not owner.strip() or len(owner)>128: raise ValueError("invalid owner")
        return owner.strip()
    @staticmethod
    def _content(content):
        if not isinstance(content,str) or not content.strip() or len(content)>12000: raise ValueError("invalid content")
        return content.strip()
    def save(self,owner,content,tags=""):
        owner=self._owner(owner); content=self._content(content)
        if not isinstance(tags,str) or len(tags)>500: raise ValueError("invalid tags")
        with self._db() as db:
            db.execute("INSERT OR IGNORE INTO river_memory(owner,content,tags) VALUES(?,?,?)",(owner,content,tags.strip()))
            row=db.execute("SELECT id FROM river_memory WHERE owner=? AND content=?",(owner,content)).fetchone()
            db.execute("DELETE FROM river_memory WHERE owner=? AND id NOT IN (SELECT id FROM river_memory WHERE owner=? ORDER BY id DESC LIMIT ?)",(owner,owner,self.retention))
            db.commit()
            return row[0]
    def search(self,owner,query,limit=8):
        owner=self._owner(owner)
        if not isinstance(query,str) or len(query)>1000: raise ValueError("invalid query")
        limit=max(1,min(int(limit),20)); terms={t.lower() for t in query.split() if len(t)>2}
        with self._db() as db: rows=db.execute("SELECT id,content,tags,created FROM river_memory WHERE owner=? ORDER BY id DESC LIMIT 500",(owner,)).fetchall()
        ranked=[r for r in rows if sum(term in (r[1]+" "+r[2]).lower() for term in terms)>0]
        ranked.sort(key=lambda r:(sum(term in (r[1]+" "+r[2]).lower() for term in terms),r[3]),reverse=True)
        return [{"id":r[0],"content":r[1],"tags":r[2],"created":r[3]} for r in ranked[:limit]]
    def update(self,owner,memory_id,content,tags=""):
        owner=self._owner(owner); content=self._content(content)
        if type(memory_id) is not int or memory_id<1: raise ValueError("invalid memory id")
        if not isinstance(tags,str) or len(tags)>500: raise ValueError("invalid tags")
        with self._db() as db:
            cur=db.execute("UPDATE river_memory SET content=?,tags=? WHERE owner=? AND id=?",(content,tags.strip(),owner,memory_id));db.commit()
            return cur.rowcount==1
    def delete(self,owner,memory_id):
        owner=self._owner(owner)
        if type(memory_id) is not int or memory_id<1: raise ValueError("invalid memory id")
        with self._db() as db:
            cur=db.execute("DELETE FROM river_memory WHERE owner=? AND id=?",(owner,memory_id));db.commit();return cur.rowcount==1
    def delete_owner(self,owner):
        owner=self._owner(owner)
        with self._db() as db:
            cur=db.execute("DELETE FROM river_memory WHERE owner=?",(owner,));db.commit();return cur.rowcount
    def export_owner(self,owner):
        owner=self._owner(owner)
        with self._db() as db: rows=db.execute("SELECT id,content,tags,created FROM river_memory WHERE owner=? ORDER BY id",(owner,)).fetchall()
        return [{"id":r[0],"content":r[1],"tags":r[2],"created":r[3]} for r in rows]
