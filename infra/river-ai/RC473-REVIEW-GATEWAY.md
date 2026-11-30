# RC473 — Evidence Review Gateway
RC473 performs offline structural validation of RC471/RC472 reports before handoff.

Checks: schema shape, evidence kinds, required claim text, duplicate IDs, score bounds, SHA-256 format, presence of source identifiers/references, contradiction list shape and rejection of automatic-decision authorization.

Warnings are not rejection criteria. Acceptance only means the structure passed these checks; it does not authenticate sources, establish truth, or approve consequential actions. Human review remains required.

Run:
```
python3 infra/river-ai/rc473_review_gateway.py report.json
python3 -m unittest discover -s infra/river-ai -p test_rc473_review_gateway.py
```
