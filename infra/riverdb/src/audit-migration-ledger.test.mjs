import test from 'node:test';
import assert from 'node:assert/strict';
import { auditMigrationLedger } from './audit-migration-ledger.mjs';
import { migrationChecksum } from './migrate.mjs';

const migrations = [
  { version: '001', file: '001_foundation.sql', sql: 'SELECT 1;' },
  { version: '002', file: '002_roles.sql', sql: 'SELECT 2;' }
];

test('classifies applied rows without checksums as requiring evidence, not verified', () => {
  const report = auditMigrationLedger({
    migrations,
    ledgerRows: [{ version: '001', checksum: null }, { version: '002', checksum: null }]
  });
  assert.deepEqual(report.map((item) => item.status), [
    'applied_without_checksum_requires_evidence',
    'applied_without_checksum_requires_evidence'
  ]);
});

test('verifies exact checksums and reports pending migrations', () => {
  const report = auditMigrationLedger({
    migrations,
    ledgerRows: [{ version: '001', checksum: migrationChecksum(migrations[0].sql) }]
  });
  assert.equal(report[0].status, 'verified_applied');
  assert.equal(report[1].status, 'pending');
});

test('flags checksum mismatches and orphaned ledger entries as stop conditions', () => {
  const report = auditMigrationLedger({
    migrations,
    ledgerRows: [
      { version: '001', checksum: 'not-the-source-checksum' },
      { version: '099', checksum: 'orphan' }
    ]
  });
  assert.deepEqual(report.map((item) => item.status), [
    'checksum_mismatch_stop',
    'pending',
    'ledger_entry_without_repository_file'
  ]);
});
