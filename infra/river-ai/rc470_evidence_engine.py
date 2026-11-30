#!/usr/bin/env python3
"""RC470 offline evidence organizer. No network access or external side effects."""
from collections import defaultdict
from datetime import datetime, timezone
import hashlib, json

KINDS={"fact","inference","hypothesis","unknown"}
def assess(records):
    groups=defaultdict(list); items=[]
    for idx,rec in enumerate(records):
        if not isinstance(rec,dict): raise ValueError("record must be an object")
        kind=rec.get("kind","unknown")
        if kind not in KINDS: raise ValueError("invalid evidence kind")
        source=str(rec.get("source_id","")).strip()
        claim=str(rec.get("claim","")).strip()
        if not claim: raise ValueError("claim is required")
        reliability=rec.get("source_reliability",0)
        if not isinstance(reliability,(int,float)) or not 0<=reliability<=1: raise ValueError("source_reliability must be 0..1")
        corroborates=rec.get("corroborates",[])
        if not isinstance(corroborates,list): raise ValueError("corroborates must be a list")
        item={"id":str(rec.get("id",f"E{idx+1}")),"kind":kind,"claim":claim,
              "source_id":source,"source_type":rec.get("source_type","unspecified"),
              "observed_at":rec.get("observed_at"),"collected_at":rec.get("collected_at"),
              "reliability":reliability,"provenance_complete":bool(source and rec.get("collected_at")),
              "corroborates":corroborates,"topic":rec.get("topic"),"position":rec.get("position")}
        if rec.get("reference"): item["reference"]=str(rec["reference"])
        if rec.get("integrity_sha256"): item["integrity_sha256"]=str(rec["integrity_sha256"])
        items.append(item)
        if item["topic"] and item["position"] is not None: groups[item["topic"]].append(item)
    contradictions=[]
    for topic,entries in groups.items():
        positions=defaultdict(list)
        for e in entries: positions[str(e["position"]).lower()].append(e["id"])
        if len(positions)>1:
            contradictions.append({"topic":topic,"positions":dict(positions),"status":"conflicting_claims_require_review"})
    scored=[]
    for e in items:
        completeness=1 if e["provenance_complete"] else 0.5
        score=round(e["reliability"]*completeness,3)
        scored.append({**e,"quality_score":score,"assessment":"verified_fact_candidate" if e["kind"]=="fact" and score>=0.75 else "unverified_or_limited"})
    return {"schema":"RC470","generated_at":datetime.now(timezone.utc).isoformat(),
            "evidence":scored,"contradictions":contradictions,
            "summary":{"total":len(scored),"facts":sum(x["kind"]=="fact" for x in scored),
                       "inferences":sum(x["kind"]=="inference" for x in scored),
                       "hypotheses":sum(x["kind"]=="hypothesis" for x in scored),
                       "unknowns":sum(x["kind"]=="unknown" for x in scored),
                       "conflicts":len(contradictions)},
            "limitations":["Scores are heuristics, not truth guarantees.","A fact candidate is not independently verified by this engine.","Human review is required for consequential decisions."]}
def main():
    import argparse
    p=argparse.ArgumentParser(); p.add_argument("input"); p.add_argument("-o","--output")
    a=p.parse_args()
    with open(a.input,encoding="utf-8") as f: data=json.load(f)
    result=assess(data if isinstance(data,list) else data.get("evidence",[]))
    out=json.dumps(result,ensure_ascii=False,indent=2)
    if a.output:
        with open(a.output,"w",encoding="utf-8") as f:f.write(out+"\n")
    else: print(out)
if __name__=="__main__": main()
