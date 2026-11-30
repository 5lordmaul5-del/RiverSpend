# RC475 — Integrated offline evidence workflow
Combines RC471 evidence pipeline → RC472 markdown composer → RC473 structural review gateway → RC474 report store.

Run:
```sh
python3 infra/river-ai/rc475_workflow.py input.json --store ./river-report-store --id report-001 -o output.json
```
The output includes the machine-readable evidence report, composed Markdown, gateway findings and optional revision-store receipt. It is offline and uses the Python standard library. It remains advisory; human review is required and no decisions are authorized. Gateway rejection is recorded; workflow outputs are not promoted to verified facts.
