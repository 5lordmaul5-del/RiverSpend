# RC472 — RiverSSAI Report Composer

RC472 transforms RC471 evidence-pipeline JSON into a deterministic Markdown review report.

- Separate sections for fact candidates, inferences, hypotheses, unknowns and contradictions.
- Executive count summary, source identifiers/references and a qualitative uncertainty indicator.
- Explicit review conclusions and non-authorization of actions.
- Offline standard-library implementation; no runtime/API integration and no external side effects.

Run:
```bash
python3 infra/river-ai/rc472_report_composer.py report.json -o composed.json
python3 -m unittest discover -s infra/river-ai -p test_rc472_report_composer.py
```

Uncertainty is a coarse heuristic, not a calibrated confidence score. Reports require human review.
