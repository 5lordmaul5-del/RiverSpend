# RC474 — Local Report Store & Audit Trail
Offline, standard-library-only registry for reports, revision snapshots, SHA-256 fingerprints, export and a chained audit log.

## Usage
```sh
python3 infra/river-ai/rc474_report_store.py save STORE report.json --id report-001
python3 infra/river-ai/rc474_report_store.py history STORE report-001
python3 infra/river-ai/rc474_report_store.py verify STORE report-001 1
python3 infra/river-ai/rc474_report_store.py audit STORE
python3 infra/river-ai/rc474_report_store.py export STORE report-001 exported.json
```
Each save stores a new revision; snapshots are not overwritten. Integrity verification detects changes to stored snapshot content and audit entries. The event log hash-chain is tamper-evident, not immutable: a filesystem owner could rewrite the entire chain. No authentication, encryption, remote storage, source verification or decision authorization is provided. Human review remains required.
