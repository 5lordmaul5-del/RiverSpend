#!/usr/bin/env python3
"""RC473 offline evidence review gateway: structural checks, never authorizes decisions."""
import json
from pathlib import Path

VERSION="RC473"
ALLOWED_KINDS={"fact","inference","hypothesis","unknown"}
def validate(report):
    errors=[]; warnings=[]
    if not isinstance(report,dict): raise ValueError("report must be a JSON object")
    evidence=report.get("evidence")
    if not isinstance(evidence,list): errors.append("evidence must be an array")
    else:
        ids=set()
        for i,item in enumerate(evidence):
            if not isinstance(item,dict): errors.append(f"evidence[{i}] must be an object"); continue
            if item.get("kind") not in ALLOWED_KINDS: errors.append(f"evidence[{i}] has invalid kind")
            if not isinstance(item.get("claim"),str) or not item["claim"].strip(): errors.append(f"evidence[{i}] claim missing")
            ident=item.get("id")
            if ident is not None:
                if not isinstance(ident,str) or ident in ids: errors.append(f"evidence[{i}] id invalid or duplicate")
                else: ids.add(ident)
            score=item.get("quality_score")
            if score is not None and (not isinstance(score,(int,float)) or not 0<=score<=1): errors.append(f"evidence[{i}] quality score outside 0..1")
            sha=item.get("integrity_sha256")
            if sha is not None and (not isinstance(sha,str) or len(sha)!=64 or any(c not in "0123456789abcdefABCDEF" for c in sha)): errors.append(f"evidence[{i}] invalid SHA256 format")
            if not item.get("source_id"): warnings.append(f"evidence[{i}] lacks source identifier")
            if not item.get("reference"): warnings.append(f"evidence[{i}] lacks reference")
    if report.get("automatic_decision") is True: errors.append("automatic_decision must not be true")
    if report.get("status") not in (None,"review_required"): warnings.append("status is not review_required")
    contradictions=report.get("contradictions",[])
    if not isinstance(contradictions,list): errors.append("contradictions must be an array")
    result={"gateway":VERSION,"accepted":not errors,"status":"review_required" if not errors else "rejected",
            "errors":errors,"warnings":warnings,"evidence_count":len(evidence) if isinstance(evidence,list) else 0,
            "human_review_required":True,"automatic_decision":False}
    return result
def main():
    import argparse
    p=argparse.ArgumentParser(description="RC473 offline evidence report gateway")
    p.add_argument("input"); p.add_argument("-o","--output")
    a=p.parse_args(); report=json.loads(Path(a.input).read_text(encoding="utf-8"))
    result=validate(report); out=json.dumps(result,ensure_ascii=False,indent=2)
    if a.output: Path(a.output).write_text(out+"\n",encoding="utf-8")
    else: print(out)
    if not result["accepted"]: raise SystemExit(2)
if __name__=="__main__": main()
