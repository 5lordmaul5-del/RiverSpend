"""RC426: River Brain composition with owner-scoped River Memory."""
from __future__ import annotations
from river_memory_owner import RiverMemory

class RiverBrain:
    """Compose model and isolated memory. Memory is retrieved before each answer."""
    def __init__(self,model,memory:RiverMemory,system_prompt=None):
        if not callable(getattr(model,"generate",None)): raise TypeError("model adapter must expose generate")
        self.model,self.memory,self.system_prompt=model,memory,system_prompt
    def ask(self,owner,question):
        if not isinstance(question,str) or not question.strip() or len(question)>50000:
            raise ValueError("invalid question")
        recalled=self.memory.search(owner,question,limit=8)
        context="\n".join("- "+item["content"] for item in recalled) or "(none)"
        prompt="Relevant memories for this user:\n"+context+"\n\nUser request:\n"+question.strip()
        return self.model.generate(prompt,system=self.system_prompt)
    def remember(self,owner,content,tags=""):
        return self.memory.save(owner,content,tags)
