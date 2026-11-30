#!/usr/bin/env python3
"""RC472 deterministic human-readable report composer. Offline, no side effects."""
import json
from pathlib import Path

VERSION = "RC472"

def compose(payload):
    if not isinstance(payload, dict): raise ValueError("payload must be a report object")
    evidence = payload.get("evidence", [])
    if not isinstance(evidence, list): raise ValueError("evidence must be an array")
    summary = payload.get("summary", {})
    if not isinstance(summary, dict): summary = {}
    contradictions = payload.get("contradictions", [])
    if not isinstance(contradictions, list): raise ValueError("contradictions must be an array")
    sections = {k: [] for k in ("fact","inference","hypothesis","unknown")}
    for item in evidence:
        if not isinstance(item, dict): raise ValueError("evidence entries must be objects")
        kind = item.get("kind", "unknown")
        if kind not in sections: raise ValueError("unsupported evidence kind")
        sections[kind].append(item)
    def entries(kind):
        rows=[]
        for e in sections[kind]:
            label=e.get("id","?")
            claim=str(e.get("claim","")).strip()
            if not claim: raise ValueError("claim is required")
            source=e.get("source_id") or "source unspecified"
            score=e.get("quality_score")
            extra=f" (quality score: {score})" if score is not None else ""
            ref=e.get("reference")
            rows.append(f"- [{label}] {claim} — source: {source}{extra}" + (f"; reference: {ref}" if ref else ""))
        return rows or ["- None recorded."]
    total=len(evidence)
    low=sum(1 for e in evidence if float(e.get("quality_score",0) or 0)<0.5)
    uncertainty="high" if contradictions or low>total/2 or any(e.get("kind")=="unknown" for e in evidence) else ("medium" if low or any(e.get("kind")!="fact" for e in evidence) else "low")
    title=str(payload.get("report_title",payload.get("title","Evidence review")))
    lines=[f"# {title}","",f"**Composer:** {VERSION}  ","**Pipeline:** {payload.get('pipeline','unspecified')}  ","**Status:** human review required  ","**Uncertainty:** {uncertainty}","",
           "## Executive summary","",
           f"Processed {total} evidence item(s): {summary.get('facts',sum(e.get('kind')=='fact' for e in evidence))} fact(s), {summary.get('inferences',sum(e.get('kind')=='inference' for e in evidence))} inference(s), {summary.get('hypotheses',sum(e.get('kind')=='hypothesis' for e in evidence))} hypothesis(es), {summary.get('unknowns',sum(e.get('kind')=='unknown' for e in evidence))} unknown(s); {len(contradictions)} contradiction(s).",
           "This summary is descriptive and is not an independent verification or automated decision.",""]
    for kind,heading in [("fact","Documented facts / fact candidates"),("inference","Inferences"),("hypothesis","Hypotheses"),("unknown","Unknowns")]:
        lines += [f"## {heading}","",*entries(kind),""]
    lines += ["## Contradictions",""]
    if contradictions:
        for c in contradictions:
            lines.append(f"- Topic: {c.get('topic','unspecified')}; status: {c.get('status','review_required')}; positions: {json.dumps(c.get('positions',{}),ensure_ascii=False)}")
    else: lines.append("- None flagged by the input pipeline.")
    lines += ["","## References and source identifiers",""]
    refs=[f"- {e.get('id','?')}: {e.get('source_id') or 'source unspecified'}"+(f" — {e.get('reference')}" if e.get('reference') else "") for e in evidence]
    lines += refs or ["- None recorded."]
    lines += ["","## Review conclusions","",
              "- Treat fact labels and quality scores as candidates, not proof.",
              "- Resolve conflicts and independently verify important claims and sources.",
              "- No action or consequential decision is authorized by this report.",""]
    return {"composer":VERSION,"report_title":title,"uncertainty":uncertainty,"markdown":"\n".join(lines),"status":"review_required","automatic_decision":False}

def main():
    import argparse
    p=argparse.ArgumentParser(description="RC472 offline human-readable evidence report composer")
    p.add_argument("input"); p.add_argument("-o","--output")
    a=p.parse_args()
    payload=json.loads(Path(a.input).read_text(encoding="utf-8"))
    result=compose(payload)
    out=json.dumps(result,ensure_ascii=False,indent=2)
    if a.output: Path(a.output).write_text(out+"\n",encoding="utf-8")
    else: print(out)
if __name__=="__main__": main()
