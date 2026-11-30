# RC470 — RSI Evidence Engine
Offline evidence structuring for RSI/RiverSSAI/ULTRON reports.

- Categorizes input as fact, inference, hypothesis, or unknown.
- Captures source identifier/type, timestamps, reference, optional SHA-256, reliability (0–1), and provenance completeness.
- Heuristic quality score = declared reliability multiplied by a provenance completeness factor (1.0 complete; 0.5 incomplete).
- Detects contradictions when records share a topic but carry distinct position values.
- Produces JSON report with counts, evidence and conflict list.

This is a triage aid, not independent verification or a truth engine. Labels `verified_fact_candidate` are candidates only. Human review is mandatory for consequential decisions. Use only public, authorized or user-provided sources. No network fetching, operational actions, targeting, covert surveillance, offensive or lethal support.

Run:
```bash
python3 infra/river-ai/rc470_evidence_engine.py evidence.json -o report.json
python3 -m unittest discover -s infra/river-ai -p test_rc470_evidence_engine.py
```
Input is either a list of records or an object containing `evidence`. Each record should include a nonempty `claim`; optional fields are listed in the engine.