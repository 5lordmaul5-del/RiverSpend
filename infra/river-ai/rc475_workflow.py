#!/usr/bin/env python3
"""RC475 offline end-to-end evidence/report workflow."""
import json, sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from rc471_evidence_pipeline import run_pipeline
from rc472_report_composer import compose
from rc473_review_gateway import validate
from rc474_report_store import ReportStore
VERSION="RC475"
def run(payload,store_root=None,report_id=None):
    try:
        report=run_pipeline(payload)
        report["report_id"]=report_id or report.get("report_id") or "report"
        composed=compose(report)
        gate=validate(report)
        output={"workflow":VERSION,"report":report,"rendered":composed,"review":gate,"status":"review_required","automatic_decision":False,"human_review_required":True}
    except (ValueError,TypeError,KeyError) as exc:
        output={"workflow":VERSION,"report":None,"rendered":None,
                "review":{"gateway":"RC473","accepted":False,"status":"rejected","errors":[str(exc)],"warnings":[],"evidence_count":0,"human_review_required":True,"automatic_decision":False},
                "status":"review_required","automatic_decision":False,"human_review_required":True}
    if store_root is not None and output["report"] is not None:
        stored=ReportStore(store_root).save(output,report_id=output["report"]["report_id"])
        output["store_receipt"]={"report_id":stored["report_id"],"revision":stored["revision"],"fingerprint_sha256":stored["fingerprint_sha256"]}
    return output
def main():
    import argparse
    p=argparse.ArgumentParser(description="RC475 local offline evidence-to-report workflow")
    p.add_argument("input"); p.add_argument("--store"); p.add_argument("--id"); p.add_argument("-o","--output")
    a=p.parse_args(); payload=json.loads(Path(a.input).read_text(encoding="utf-8"))
    out=run(payload,a.store,a.id); encoded=json.dumps(out,ensure_ascii=False,indent=2)
    if a.output: Path(a.output).write_text(encoded+"\n",encoding="utf-8")
    else: print(encoded)
    if not out["review"]["accepted"]: raise SystemExit(2)
if __name__=="__main__": main()
