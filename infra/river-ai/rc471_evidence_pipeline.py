#!/usr/bin/env python3
"""RC471 pipeline boundary for RiverSSAI evidence reports; offline and side-effect free."""
import json
from pathlib import Path
from rc470_evidence_engine import assess

PIPELINE_VERSION="RC471"
def run_pipeline(payload):
    if isinstance(payload,list):
        records=payload
    elif isinstance(payload,dict):
        records=payload.get("evidence")
        if records is None: raise ValueError("payload must contain evidence array")
        if not isinstance(records,list): raise ValueError("evidence must be an array")
    else: raise ValueError("payload must be an object or evidence array")
    report=assess(records)
    report["pipeline"]="RC471"
    report["report_id"]=str(payload.get("report_id","")) if isinstance(payload,dict) else ""
    report["report_title"]=str(payload.get("title","Evidence review")) if isinstance(payload,dict) else "Evidence review"
    report["status"]="review_required"
    report["handoff"]={"consumer":"RiverSSAI/ULTRON","format":"json","automatic_decision":False}
    return report

def main():
    import argparse
    parser=argparse.ArgumentParser(description="RC471 offline evidence pipeline")
    parser.add_argument("input"); parser.add_argument("-o","--output")
    args=parser.parse_args()
    payload=json.loads(Path(args.input).read_text(encoding="utf-8"))
    result=run_pipeline(payload); encoded=json.dumps(result,ensure_ascii=False,indent=2)
    if args.output: Path(args.output).write_text(encoded+"\n",encoding="utf-8")
    else: print(encoded)
if __name__=="__main__": main()
