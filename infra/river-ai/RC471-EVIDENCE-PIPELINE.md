# RC471 — Evidence Pipeline Integration
RC471 wraps RC470 with a stable report boundary for RiverSSAI / ULTRON.

- Accepts an evidence list or a JSON object with an evidence list.
- Adds report metadata, pipeline version, review status and handoff contract.
- Always marks the report `review_required`; it cannot trigger actions or decisions.
- Rejects malformed payload shapes and delegates evidence validation/assessment to RC470.
- CLI supports stdout or a local JSON report file.

Run offline:
```bash
python3 infra/river-ai/rc471_evidence_pipeline.py input.json -o report.json
python3 -m unittest discover -s infra/river-ai -p test_rc471_evidence_pipeline.py
```
This is a local report-format integration, not yet wired to a live RiverSSAI runtime/API.