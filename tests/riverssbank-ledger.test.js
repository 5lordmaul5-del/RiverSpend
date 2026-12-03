'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildBalancedJournal, assertUniqueIdempotencyKeys } = require('../lib/riverssbank/ledger');

const valid = {
  idempotencyKey: 'sandbox-order-001',
  reference: 'order-001',
  currency: 'EUR',
  postings: [
    { accountId: 'sandbox-clearing', side: 'debit', amountMinor: 1250 },
    { accountId: 'sandbox-seller-payable', side: 'credit', amountMinor: 1000 },
    { accountId: 'sandbox-platform-fees', side: 'credit', amountMinor: 250 }
  ]
};

test('creates an immutable balanced journal in sandbox only', () => {
  const journal = buildBalancedJournal(valid);
  assert.equal(journal.totalMinor, 1250);
  assert.equal(journal.environment, 'sandbox_simulation');
  assert.equal(Object.isFrozen(journal), true);
  assert.equal(Object.isFrozen(journal.postings), true);
});

test('rejects unbalanced journals', () => {
  assert.throws(() => buildBalancedJournal({ ...valid, postings: [
    { accountId: 'a', side: 'debit', amountMinor: 100 },
    { accountId: 'b', side: 'credit', amountMinor: 99 }
  ] }), /sbilanciato/);
});

test('rejects invalid amount, side, currency and too few postings', () => {
  assert.throws(() => buildBalancedJournal({ ...valid, postings: [
    { accountId: 'a', side: 'debit', amountMinor: 0 },
    { accountId: 'b', side: 'credit', amountMinor: 0 }
  ] }), /Importo/);
  assert.throws(() => buildBalancedJournal({ ...valid, currency: 'EURO' }), /Valuta/);
  assert.throws(() => buildBalancedJournal({ ...valid, postings: [valid.postings[0]] }), /da 2 a 100/);
});

test('rejects mixed currencies and duplicate idempotency keys', () => {
  assert.throws(() => buildBalancedJournal({ ...valid, postings: [
    { accountId: 'a', side: 'debit', amountMinor: 100, currency: 'EUR' },
    { accountId: 'b', side: 'credit', amountMinor: 100, currency: 'USD' }
  ] }), /Valuta/);
  assert.throws(() => assertUniqueIdempotencyKeys([
    { idempotencyKey: 'same' }, { idempotencyKey: 'same' }
  ]), /duplicata/);
});

test('rejects floating-point amounts', () => {
  assert.throws(() => buildBalancedJournal({ ...valid, postings: [
    { accountId: 'a', side: 'debit', amountMinor: 10.5 },
    { accountId: 'b', side: 'credit', amountMinor: 10.5 }
  ] }), /Importo/);
});
